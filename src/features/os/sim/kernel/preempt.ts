// The preemptive part of the kernel (OS 3 and up): its options, the code helpers that depend on them, and its blocks (the preempt.*.ts files) in the order they are emitted.

import { copyRow } from '../asmtext';
import { INTC_BASE, INTC_REG, KSLOT, PCH_RESULT_WORDS } from '@/core/sim/memmap';
import { CURP, FREE_FRAMES, JOB_ROW_ADDR, NIC_EV, PCB, PC_CURP, PFSB } from './layout';
import { kdone3Asm, kfault3Asm } from './preempt.end';
import { kpf3Asm, kpkillAsm } from './preempt.fault';
import { kidleAsm, kallocAsm, kfl1Asm } from './preempt.free';
import { ktimerAsm } from './preempt.pick';
import { kstRunAsm } from './preempt.run';
import { kstartAsm } from './preempt.start';
import type { PreemptCtx, PreemptOpts } from './types';

/** `curp`: on the multicore kernel, the PCB is in the core's block; else it is at a fixed place. */
const curpOf = ({ smp, at }: PreemptOpts, rd: string, tmp: string): string[] =>
  smp
    ? [
        `  li ${tmp}, ${INTC_BASE}`,
        `  lw ${tmp}, ${INTC_REG.CORE_ID}(${tmp})`,
        `  slli ${tmp}, ${tmp}, 6`,
        `  lw ${rd}, ${at.coreBlocks + PC_CURP}(${tmp})`,
      ]
    : [`  lw ${rd}, ${CURP}(zero)`];
/** The big kernel lock taken inline (clobbers a, b, c): the multicore frame allocator is called with interrupts off. */
const lockOf = ({ smp, at }: PreemptOpts, tag: string, [a, b, c]: readonly [string, string, string]): string[] =>
  smp
    ? [
        `  li ${a}, ${at.lock}`,
        `  li ${b}, 1`,
        `${tag}:`,
        `  lw ${c}, 0(${a})`,
        `  bne ${c}, zero, ${tag}`,
        `  amoswap ${c}, ${b}, (${a})`,
        `  bne ${c}, zero, ${tag}`,
      ]
    : []; // read first: a spinner on the shared L2 port would starve the holder
/** A job's slot (a0) has been marked done: when it is a network job, its result is for the NIC (clobbers t0). The flag is set after the state, so that the driver finds the result. */
const nicKick = (tag: string): string[] => [
  `  lw t0, ${KSLOT.KEY}(a0)`,
  `  bge t0, zero, ${tag}`,
  '  li t0, 1',
  `  sw t0, ${NIC_EV}(zero)`,
  `${tag}:`,
];
const rowSave: readonly string[] = [
  `  li t1, ${JOB_ROW_ADDR}`,
  `  addi t2, t0, ${PCB.ROW}`,
  ...copyRow(['t1', 't2', 't4'], PCH_RESULT_WORDS),
];

/** The options of `preemptive` and the code helpers that depend on them. `pf` is in the core's block (s3 points at it) or at its fixed place. */
const preemptCtx = (o: PreemptOpts): PreemptCtx => {
  const { smp, at } = o;
  return {
    ...o,
    K: at.scratch,
    FL: at.jobFrames,
    FREE: at.jobFrames + FREE_FRAMES,
    curp: (rd: string, tmp: string): string[] => curpOf(o, rd, tmp),
    curpf: (rd: string): string[] => (smp ? [`  lw ${rd}, ${PC_CURP}(s3)`] : curpOf(o, rd, rd)),
    pf: (off: number): string => (smp ? `${off}(s3)` : `${PFSB + off}(zero)`),
    lockIn: (tag: string, regs: readonly [string, string, string]): string[] => lockOf(o, tag, regs),
    unlockIn: (a: string): string[] => (smp ? [`  li ${a}, ${at.lock}`, `  sw zero, 0(${a})`] : []),
    lock: smp ? ['  call klk'] : [],
    unlock: smp ? ['  call kuk'] : [],
    nicKick,
    rowSave,
  };
};

/**
 * The timer handler and scheduler, the page-fault handler that hands out frames, the job start that builds an address space, and the ends of a job. Contexts are
 * the job slots plus the kernel's own (index 8); the timer rotates through the ones that can run. See docs/OS.md "Preemption".
 */
export function preemptive(o: PreemptOpts): string[] {
  const ctx = preemptCtx(o);
  return [
    ...ktimerAsm(ctx),
    ...kdone3Asm(ctx),
    ...kfault3Asm(ctx),
    ...kfl1Asm(ctx),
    ...kallocAsm(ctx),
    ...kidleAsm(ctx),
    ...kstartAsm(ctx),
    ...kstRunAsm(ctx),
    ...kpf3Asm(ctx),
    ...kpkillAsm(ctx),
  ];
}
