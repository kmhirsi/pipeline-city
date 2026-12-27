// The preemptive kernel: the interrupt handler (`ktimer`). The scheduler, where it goes on, is in `preempt.pick.ts`.

import { INTC_BASE, INTC_REG, IRQ, KSLOT } from '@/core/sim/memmap';
import {
  CURP,
  IDLE,
  KTSB,
  KWORK,
  LAST_RAN,
  NIC_EV,
  PCB,
  PCBS,
  PC_CURP,
  PC_NEXT,
  PC_SCR,
  PC_SCR2,
  RUNNING,
} from './layout';
import { REGS, canRun, roff } from './shared';
import type { PreemptCtx } from './types';

const DEVICES = (1 << IRQ.NIC) | (1 << IRQ.USB);

interface Scratch {
  t0: string;
  t1: string;
  t2: string;
  lines: string;
}

/** Where the short part of the handler keeps t0, t1, t2 and the pending lines: in the core's block (the last two over the page-fault handler's words, which are free here), or at fixed places. */
const scratch = (smp: boolean): Scratch =>
  smp
    ? { t0: `${PC_SCR}(t0)`, t1: `${PC_SCR2}(t0)`, t2: '0(t0)', lines: '4(t0)' }
    : { t0: `${KTSB}(zero)`, t1: `${KTSB + 4}(zero)`, t2: `${KTSB + 8}(zero)`, lines: `${KTSB + 12}(zero)` };

/** The program t1 was interrupted: `ktmr` (back to it) unless its slice is over. On several cores an idle one is woken when there is work for the kernel. */
const sliceOverAsm = ({ smp, at }: PreemptCtx, { lines }: Scratch): string[] =>
  smp
    ? [
        '  blt t2, t1, kpick', // an idle core has nothing to save
        `  lw t2, ${lines}`,
        `  andi t2, t2, ${1 << IRQ.TIMER}`,
        '  bne t2, zero, ktm2',
        `  lw t2, ${KWORK}(zero)`,
        '  beq t2, zero, ktmr',
        `  lw t2, ${at.kernelPcb + PCB.CORE}(zero)`,
        '  bne t2, zero, ktmr', // the kernel runs on another core
        `  lw t2, ${IDLE}(zero)`,
        '  beq t2, zero, ktmr', // no core is idle: it waits for the end of a job or of a slice
        '  sub t1, zero, t2',
        '  and t2, t2, t1',
        `  li t1, ${INTC_BASE}`,
        `  sw t2, ${INTC_REG.IPI}(t1)`,
        '  j ktmr',
        'ktm2:',
      ]
    : [`  lw t2, ${lines}`, `  andi t2, t2, ${1 << IRQ.TIMER}`, '  beq t2, zero, ktmr']; // the kernel's work waits for the end of the job or of its slice

/**
 * The short part of the interrupt handler (it borrows t0 to t2): notes what the devices want, and goes back at once when that is all: the kernel is running and sees it by itself, or another core
 * takes it. Else the context is saved and `ktimer1` goes on.
 */
export const ktimerTopAsm = (ctx: PreemptCtx): string[] => {
  const { smp } = ctx,
    own = scratch(smp);
  return [
    // ---- an interrupt ----
    'ktimer:', // several cores: the core's own stub has saved t0 in its block and left the block's address in it
    ...(smp ? [] : [`  sw t0, ${own.t0}`]),
    `  sw t1, ${own.t1}`,
    `  sw t2, ${own.t2}`,
    `  li t1, ${INTC_BASE}`,
    // acknowledge only the lines that are seen pending here: one that rises after is taken again
    `  lw t2, ${INTC_REG.PENDING}(t1)`,
    `  sw t2, ${INTC_REG.ACK}(t1)`,
    `  sw t2, ${own.lines}`,
    // a device's line (core 0 takes them): there is work for the kernel's context, the bottom half
    `  andi t2, t2, ${DEVICES}`,
    '  beq t2, zero, ktm1',
    `  sw t2, ${KWORK}(zero)`,
    `  andi t2, t2, ${1 << IRQ.NIC}`,
    '  beq t2, zero, ktm1',
    `  sw t2, ${NIC_EV}(zero)`,
    'ktm1:',
    `  lw t1, ${smp ? `${PC_CURP}(t0)` : `${CURP}(zero)`}`,
    `  li t2, ${ctx.at.kernelPcb}`,
    '  beq t1, t2, ktmr', // the kernel is never made to wait: it stops by itself (`kidle`)
    ...sliceOverAsm(ctx, own),
    `  lw t2, ${own.t2}`,
    `  sw t2, ${roff('t2')}(t1)`,
    `  lw t2, ${own.t0}`,
    `  sw t2, ${roff('t0')}(t1)`,
    `  lw t2, ${own.t1}`,
    `  sw t2, ${roff('t1')}(t1)`,
    `  lw t2, ${own.lines}`,
    '  mv t0, t1',
    '  mv t1, t2',
    '  j ktimer1',
    'ktmr:',
    `  lw t2, ${own.t2}`,
    `  lw t1, ${own.t1}`,
    `  lw t0, ${own.t0}`,
    '  iret',
  ];
};

/**
 * On a server every core looks at a long table when its slice is over, one after the other. So the program goes on when a core is idle (nobody waits), and when another core has the big lock: the
 * next slice is soon enough.
 */
const goOnAsm = ({ at }: PreemptCtx): string[] =>
  at.many === null
    ? []
    : [`  lw t2, ${IDLE}(zero)`, '  bne t2, zero, kpres', `  lw t2, ${at.lock}(zero)`, '  bne t2, zero, kpres'];

/** The slice of the program at t0 is over: back to it (`kpres`) unless another one waits for a core. OS 4 has long slices, and lets `kpick` find out. */
const waitsAsm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, at } = ctx;
  if (thr) {
    return goOnAsm(ctx);
  }
  return smp
    ? [
        ...goOnAsm(ctx),
        `  li t3, ${at.kernelPcb}`,
        `  li t2, ${PCBS}`,
        'ktq:',
        ...canRun(['t2', 't4'], 'ktn'),
        '  j ktov',
        'ktn:',
        `  addi t2, t2, ${PCB.BYTES}`,
        '  bne t2, t3, ktq',
        '  j kpres',
      ]
    : [`  lw t4, ${RUNNING}(zero)`, '  addi t4, t4, -1', '  beq t4, zero, kpres'];
};

/** A slice in the watchdog's count is 2 to this many cycles, a little less than it is (`sliceFor`): a job gets its limit in full, and only for its own time. */
const SLICE_BITS = { pre: 12, thr: 14 };

/** The long part of the interrupt handler: the program goes on, unless there is work for the kernel, or its slice is over and another one waits. */
export const ktimerLongAsm = (ctx: PreemptCtx, { smp, thr, at, rowSave } = ctx): string[] => [
  'ktimer1:', // t0 = the PCB (t0, t1 and t2 are saved in it), t1 = the lines
  ...REGS.filter((r) => !['t0', 't1', 't2'].includes(r)).map((r) => `  sw ${r}, ${roff(r)}(t0)`),
  `  li t2, ${INTC_BASE}`,
  `  lw t2, ${INTC_REG.EPC}(t2)`,
  `  sw t2, ${PCB.PC}(t0)`,
  `  andi s3, t1, ${1 << IRQ.TIMER}`,
  '  mv t1, t0',
  '  beq s3, zero, ktsw', // the kernel has work, or the program waits for memory
  `  lw t2, ${PCB.USED}(t0)`,
  '  addi t2, t2, 1',
  `  sw t2, ${PCB.USED}(t0)`,
  `  lw t4, ${PCB.SLOT}(t0)`,
  ...(thr ? [`  lw t3, ${KSLOT.DEAD}(t4)`, '  bne t3, zero, kthrdead'] : []), // a thread of a job that was killed ends here
  // the watchdog: the job's slices against its limit (less one, so that 0 is no limit)
  `  slli t2, t2, ${SLICE_BITS[thr ? 'thr' : 'pre']}`,
  `  lw t3, ${KSLOT.LIMIT}(t4)`,
  '  addi t3, t3, -1',
  '  bltu t3, t2, ktimeout',
  `  lw t4, ${KWORK}(zero)`,
  ...(smp
    ? ['  beq t4, zero, ktq0', `  lw t4, ${at.kernelPcb + PCB.CORE}(zero)`, '  beq t4, zero, ktov', 'ktq0:']
    : ['  bne t4, zero, ktov']),
  ...waitsAsm(ctx),
  'ktov:', // its slice is over and another one waits
  ...(smp
    ? [
        `  li t2, ${INTC_BASE}`,
        `  lw t2, ${INTC_REG.CORE_ID}(t2)`,
        '  slli t2, t2, 6',
        `  sw zero, ${at.coreBlocks + PC_NEXT}(t2)`,
      ]
    : [`  sw zero, ${LAST_RAN}(zero)`]),
  'ktsw:', // t0 = its PCB
  ...rowSave,
  // falls into kpick
];
