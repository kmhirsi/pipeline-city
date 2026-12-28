// The preemptive kernel: the scheduler (`kpick`). The interrupt handler, which ends here, is in `preempt.irq.ts`.
//
// The kernel is one more context. It runs only when there is something for it to do (`KWORK`: a job ended, the network or the USB port raised its line) and then goes before the programs.
// A core with nothing to run parks with its timer off, and is woken by an interrupt from another core when a context can run. So with a core for each program nobody pays for the scheduler.

import { copyRow } from '../asmtext';
import { INTC_BASE, INTC_REG, MMU_BASE, MMU_REG, PCH_RESULT_WORDS, TIMER_BASE, TIMER_REG } from '@/core/sim/memmap';
import { CURP, IDLE, JOB_ROW_ADDR, KWORK, LAST_RAN, PCB, PCBS, PC_CURP, PC_NEXT, RUNNING, sliceFor } from './layout';
import { ktimerLongAsm, ktimerTopAsm } from './preempt.irq';
import { JOB_CORES, REGS, canRun, roff } from './shared';
import type { Places } from './places';
import type { PreemptCtx } from './types';

/**
 * An idle core, if there is one, looks for something to run (clobbers t2 and t3). `t4`: a job of t4 threads that is not 1 wakes them all, and so does a t4 of `POOL3.WAITS`.
 * Each core that wakes takes the big lock for its look, so none is woken for nothing.
 */
export const wakeIdle = (who: 'one' | 't4', tag: string): string[] => [
  `  lw t2, ${IDLE}(zero)`,
  `  beq t2, zero, ${tag}`,
  ...(who === 'one' ? [] : [`  addi t3, ${who}, -1`, '  bne t3, zero, 12']),
  '  sub t3, zero, t2',
  '  and t2, t2, t3', // the lowest of them
  `  li t3, ${INTC_BASE}`,
  `  sw t2, ${INTC_REG.IPI}(t3)`,
  `${tag}:`,
];

/** `kpick` on several cores: the lock, this core's block (s1 + `Places.coreBlocks`), the claim of the context that ran given up. */
const kpickEnterAsm = ({ at }: PreemptCtx): string[] => [
  // The scan runs under the big lock. A context belongs to one core at a time (PCB.CORE, the core number + 1), so a core only takes one that is free.
  'kpick:',
  `  li t1, ${INTC_BASE}`,
  `  lw s0, ${INTC_REG.CORE_ID}(t1)`,
  '  slli s1, s0, 6',
  ...(at.many === null ? [] : ['  li a0, 0']), // on a server a0 says at `kpgo` whether another idle core has to look: this one was idle, or its scan saw more that can run
  '  call klk',
  `  lw t0, ${at.coreBlocks + PC_CURP}(s1)`,
  `  li t3, ${at.idlePcb}`,
  '  beq t0, t3, kpi',
  `  lw t3, ${PCB.CORE}(t0)`,
  '  addi t3, t3, -1',
  '  bne t3, s0, kps', // a finished job has given it up already
  `  lw t3, ${PCB.WAIT}(t0)`,
  `  sw t3, ${PCB.CORE}(t0)`, // free, or waiting for memory
  '  j kps',
  'kpi:', // the core was idle
  ...(at.many === null ? [] : ['  li a0, 1']),
  '  li t4, 1',
  '  sll t4, t4, s0',
  '  sub t3, zero, t4',
  `  li t4, ${IDLE}`,
  '  amoadd t3, t3, (t4)',
  'kps:',
];

/**
 * OS 4 on a PC, the core s0: a1 = 0 when it takes only the extra threads of a job of several. Two programs on one core share its small cache and its TLB, and both are slow, so the second threads of
 * such a core are for the jobs of several threads.
 */
const anyJobAsm = (at: Places): string[] =>
  at.many === null ? [`  lw a1, ${JOB_CORES}(zero)`, '  srl a1, a1, s0'] : [];

/**
 * Looks at the programs' contexts and leaves in a2 the one with the lowest key (0: none can run): the slices it has used, and on several cores the ones this core ran last first. One context per job
 * (not on OS 4): the scan ends when it has seen as many jobs as run.
 */
const scanAsm = ({ smp, thr, at }: PreemptCtx): string[] => [
  ...(at.many === null ? [] : ['  li a0, -1']), // how many more can run
  '  li a2, 0', // the best PCB
  '  li a3, 2147483647', // its key
  `  li t2, ${PCBS}`,
  at.many === null || !thr ? `  li t1, ${at.kernelPcb}` : `  lw t1, ${at.many.top}(zero)`, // (a server has many contexts: only those in use)
  ...(thr ? anyJobAsm(at) : [`  lw a1, ${RUNNING}(zero)`]),
  'kpn:', // t2 = the PCB to look at next
  at.many === null ? '  beq t2, t1, kpe0' : '  bge t2, t1, kpe0',
  '  mv t0, t2',
  `  addi t2, t2, ${PCB.BYTES}`,
  `  lw t3, ${PCB.SLOT}(t0)`,
  '  beq t3, zero, kpn',
  ...(thr ? [] : ['  addi a1, a1, -1']),
  `  lw t3, ${PCB.CORE}(t0)`,
  '  bne t3, zero, kpn3',
  ...(thr && at.many === null
    ? ['  bne a1, zero, kpn1', `  lw t3, ${PCB.TIDX}(t0)`, '  beq t3, zero, kpn3', 'kpn1:']
    : []),
  ...(at.many === null ? [] : ['  addi a0, a0, 1']),
  `  lw t4, ${PCB.USED}(t0)`,
  '  slli t4, t4, 1',
  ...(smp
    ? [
        `  lw t3, ${PCB.LAST}(t0)`,
        '  beq t3, zero, kpn2',
        '  addi t3, t3, -1',
        '  beq t3, s0, kpn2',
        '  addi t4, t4, 1', // another core has its data in its cache
        'kpn2:',
      ]
    : []),
  '  bge t4, a3, kpn3',
  '  mv a2, t0',
  '  mv a3, t4',
  'kpn3:',
  thr ? '  j kpn' : '  bne a1, zero, kpn',
  'kpe0:',
];

/** One migration more (clobbers `reg`, on a server t4 too). */
const addOne = ({ many, migrations }: Places, reg: string): string[] => {
  const [load, word] = many === null ? [[], `${migrations}(zero)`] : [[`  li t4, ${migrations}`], '0(t4)'];
  return [...load, `  lw ${reg}, ${word}`, `  addi ${reg}, ${reg}, 1`, `  sw ${reg}, ${word}`];
};

/** `kpick` on several cores: the kernel first when it has work, then the program that has run the least. The context a2 is this core's from here on. */
const kpickScanAsm = (ctx: PreemptCtx, { thr, at } = ctx, n = at.many === null ? 'a0' : 'a1'): string[] => [
  `  li a2, ${at.kernelPcb}`,
  `  lw t3, ${KWORK}(zero)`,
  '  beq t3, zero, kpp',
  `  lw t3, ${PCB.CORE}(a2)`,
  '  beq t3, zero, kpgo',
  'kpp:',
  // a program that was only interrupted goes on
  `  lw a2, ${at.coreBlocks + PC_NEXT}(s1)`,
  '  beq a2, zero, kpp1',
  ...canRun(['a2', 't3'], 'kpp1'),
  '  j kpp2',
  'kpp1:',
  ...scanAsm(ctx),
  '  beq a2, zero, kpnone',
  'kpp2:',
  `  sw a2, ${at.coreBlocks + PC_NEXT}(s1)`,
  '  addi t3, s0, 1',
  ...(thr
    ? [
        `  lw t4, ${PCB.LAST}(a2)`,
        '  beq t4, zero, kpg1',
        '  beq t4, t3, kpg1',
        ...addOne(at, n), // a migration: another core ran it last
        'kpg1:',
      ]
    : []),
  `  sw t3, ${PCB.LAST}(a2)`,
  'kpgo:',
  ...(at.many === null ? [] : ['  beq a0, zero, kpp3', '  call kwidle', 'kpp3:']),
  '  addi t3, s0, 1',
  `  sw t3, ${PCB.CORE}(a2)`, // claimed
  `  sw a2, ${at.coreBlocks + PC_CURP}(s1)`,
  '  call kuk',
  '  mv t1, a2', // t1 = its PCB
  `  li t3, ${INTC_BASE}`,
  `  li t4, ${at.kernelPcb}`,
  '  beq t1, t4, kpk',
  `  sw s0, ${INTC_REG.ROW_BASE}(t3)`, // a program's output row is its core's
];

/** `kpick` on one core: the kernel when it has work, else the program that has run the least, else the kernel. */
const kpickOneAsm = (ctx: PreemptCtx): string[] => [
  'kpick:',
  `  lw t3, ${KWORK}(zero)`,
  '  bne t3, zero, kpk0',
  'kpp0:',
  // a program that was only interrupted goes on
  `  lw a2, ${LAST_RAN}(zero)`,
  '  beq a2, zero, kpp1',
  ...canRun(['a2', 't3'], 'kpp1'),
  '  j kpp2',
  'kpp1:',
  ...scanAsm(ctx),
  'kpp2:',
  '  mv t1, a2',
  `  sw t1, ${LAST_RAN}(zero)`,
  '  bne t1, zero, kpgo',
  'kpk0:', // the kernel
  `  li t1, ${ctx.at.kernelPcb}`,
  `  sw t1, ${CURP}(zero)`,
  '  j kpk',
  'kpgo:', // t1 = its PCB
];

/** `preemptive`: the code from `ktimer` on. */
export const ktimerAsm = (ctx: PreemptCtx): string[] => {
  const { smp, thr } = ctx;
  return [
    ...ktimerTopAsm(ctx),
    ...ktimerLongAsm(ctx),
    ...(smp ? [...kpickEnterAsm(ctx), ...kpickScanAsm(ctx)] : kpickOneAsm(ctx)),
    `  li t2, ${JOB_ROW_ADDR}`, // the program finds its output row as it left it
    `  addi t3, t1, ${PCB.ROW}`,
    ...copyRow(['t3', 't2', 'a0'], PCH_RESULT_WORDS),
    `  li t3, ${sliceFor(thr)}`,
    ...(smp ? [] : [`  sw t1, ${CURP}(zero)`]),
    `  li t2, ${TIMER_BASE}`,
    `  sw t3, ${TIMER_REG.INTERVAL}(t2)`, // a whole slice
    `  li t2, ${MMU_BASE}`,
    `  lw t3, ${PCB.TABLE}(t1)`,
    `  sw t3, ${MMU_REG.TABLE}(t2)`, // its address space (the TLB is emptied)
    '  li t3, 4',
    `  sw t3, ${MMU_REG.CONTROL}(t2)`, // translation comes on with the `iret`
    'kpres:', // t1 = the PCB of this core's context
    `  li t2, ${INTC_BASE}`,
    `  lw t3, ${PCB.PC}(t1)`,
    `  sw t3, ${INTC_REG.EPC}(t2)`,
    ...REGS.filter((r) => r !== 't1').map((r) => `  lw ${r}, ${roff(r)}(t1)`),
    `  lw t1, ${roff('t1')}(t1)`,
    '  iret',
    // the kernel's context has no registers to load: it begins at the top of its loop, and has no slices
    'kpk:',
    ...(smp ? [`  sw zero, ${INTC_REG.ROW_BASE}(t3)`] : [`  li t3, ${INTC_BASE}`]), // it writes the status line at the top of the display
    `  li t2, ${TIMER_BASE}`,
    `  sw zero, ${TIMER_REG.INTERVAL}(t2)`,
    `  li t2, ${MMU_BASE}`,
    `  sw zero, ${MMU_REG.CONTROL}(t2)`, // it runs with physical addresses
    '  li sp, 65536',
    '  la t0, kloop',
    `  sw t0, ${INTC_REG.EPC}(t3)`,
    '  iret',
  ];
};
