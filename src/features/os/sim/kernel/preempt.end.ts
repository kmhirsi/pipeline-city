// The preemptive kernel: the end of a job (`kdone`, `kthrdead`) and a killed job (`kfault`).

import { copyRow } from '../asmtext';
import { INTC_BASE, INTC_REG, JobState, KSLOT, MMU_BASE, MMU_REG, PCH_RESULT_WORDS } from '@/core/sim/memmap';
import { CURP, JOB_ROW_ADDR, KFAULTS, KSTK, KWORK, NIC_EV, PCB, PC_CURP, REQUEUED, RUNNING } from './layout';
import { contextFreed, queuePut, ringPut } from './many';
import type { PreemptCtx } from './types';
import { ktimeoutAsm } from './watchdog';

/** One job fewer runs, and the kernel has a result to deliver (`KWORK`: any value but 0). */
const jobOver: readonly string[] = [
  `  li t0, ${RUNNING}`,
  '  li t1, -1',
  '  amoadd t1, t1, (t0)',
  `  sw sp, ${KWORK}(zero)`,
];

/** The slot a0 has its result, or is in the queue again (`REQUEUED`). Its frames are back by now. */
const slotOver = ({ at }: PreemptCtx): string[] => [
  `  lw t0, ${KSLOT.DEAD}(a0)`,
  `  andi t0, t0, ${REQUEUED}`,
  '  sub t0, zero, t0',
  `  addi t0, t0, ${JobState.Result}`,
  `  sw t0, ${KSLOT.STATE}(a0)`,
  ...(at.many === null
    ? []
    : [`  addi t0, t0, ${-JobState.Queued}`, '  bne t0, zero, kso', ...queuePut(at.many, 'a0'), 'kso:']),
];

/** A job's slot (a0) has been marked done: when it is a network job, its result is for the NIC (clobbers t0). The flag is set after the state, so that the driver finds the result. */
const nicKick = ({ at }: PreemptCtx, tag: string): string[] => [
  `  lw t0, ${KSLOT.KEY}(a0)`,
  `  bge t0, zero, ${tag}`,
  '  li t0, 1',
  ...(at.many === null ? [] : ringPut(at.many.done, 'a0')),
  `  sw t0, ${NIC_EV}(zero)`,
  `${tag}:`,
];

/** `preemptive`: the code from `kthrdead` on. */
export const kthrdeadAsm = (ctx: PreemptCtx): string[] => {
  const { KD, curp } = ctx;
  return [
    // OS 4: the context ends (it is free for another job); the last thread of the job gives the frames back and marks the slot done
    ...curp('t0', 't1'),
    `  lw a1, ${PCB.TABLE}(t0)`,
    '  call klk',
    `  sw zero, ${PCB.SLOT}(t0)`,
    `  sw zero, ${PCB.CORE}(t0)`,
    ...contextFreed(ctx.at.many, 't1', 't2'),
    `  lw t1, ${KSLOT.LIVE}(a0)`,
    '  addi t1, t1, -1',
    `  sw t1, ${KSLOT.LIVE}(a0)`,
    '  call kuk',
    '  bne t1, zero, kpick',
    `  li t1, ${KD}`,
    '  sub t1, a0, t1',
    '  srli t1, t1, 6',
    '  addi t1, t1, 1',
    '  call kfreeown',
    ...slotOver(ctx),
    ...nicKick(ctx, 'knk3'),
    ...jobOver,
    '  j kpick',
    'kthrdead:', // a thread of a killed job found out at its interrupt: t1 = its PCB
    `  lw a0, ${PCB.SLOT}(t1)`,
    '  j kfinish',
  ];
};

/** `preemptive`: a part of its code. */
export const jobEndAsm = (ctx: PreemptCtx): string[] => {
  const { smp, KD, curp } = ctx;
  return [
    ...curp('t0', 't1'),
    `  lw a1, ${PCB.TABLE}(t0)`,
    `  li t1, ${KD}`,
    '  sub t1, a0, t1',
    '  srli t1, t1, 6',
    '  addi t1, t1, 1',
    '  call kfreeown',
    ...curp('t0', 't1'),
    `  sw zero, ${PCB.SLOT}(t0)`, // the context is free for another job
    ...(smp ? [`  sw zero, ${PCB.CORE}(t0)`] : []), // the job lets go of its core's claim
    ...slotOver(ctx),
    ...nicKick(ctx, smp ? 'knk2' : 'knk1'),
    ...jobOver,
    '  j kpick',
  ];
};

/** `preemptive`: the code from `kdone` on. */
export const kdone3Asm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, at } = ctx;
  return [
    // ---- a job finished (it jumped to the ROM done vector, which lands here) ----
    'kdone:',
    `  li t2, ${INTC_BASE}`,
    `  sw zero, ${INTC_REG.CTRL}(t2)`, // nothing interrupts the end of a job
    `  li t1, ${MMU_BASE}`,
    `  sw zero, ${MMU_REG.CONTROL}(t1)`, // physical addresses from here on (the program's address space has only these first lines of the kernel)
    `  li sp, ${KSTK}`,
    ...(smp
      ? [
          `  lw t0, ${INTC_REG.CORE_ID}(t2)`,
          '  slli t1, t0, 8',
          '  sub sp, sp, t1', // this core's end-of-job stack
          '  slli t0, t0, 6',
          `  lw t0, ${at.coreBlocks + PC_CURP}(t0)`,
        ]
      : [`  lw t0, ${CURP}(zero)`]),
    `  lw a0, ${PCB.SLOT}(t0)`,
    ...(thr
      ? [
          `  lw t4, ${PCB.TIDX}(t0)`,
          '  bne t4, zero, kdn',
          '  call klk',
          `  lw t1, ${KSLOT.DEAD}(a0)`,
          '  bne t1, zero, kdu',
        ]
      : []), // thread 0 writes the job's result, under the lock so that a fault cannot write at the same time
    `  li t0, ${JOB_ROW_ADDR}`,
    `  addi t1, a0, ${KSLOT.RESULT}`,
    ...copyRow(['t0', 't1', 't3'], PCH_RESULT_WORDS),
    ...(thr ? ['kdu:', '  call kuk', 'kdn:'] : []),
  ];
};

/** `preemptive`: the code from `kfault` on. */
export const kfault3Asm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, curp } = ctx;
  return [
    '  j kfinish',

    // ---- a job ran past its limit, or touched memory it may not (or the frames ran out): it is killed, its result is the fault text ----
    ...ktimeoutAsm({ paged: true, smp }),
    'kfault:',
    ...(smp
      ? [
          `  li t2, ${INTC_BASE}`,
          `  lw t0, ${INTC_REG.CORE_ID}(t2)`,
          '  slli t1, t0, 8',
          `  li sp, ${KSTK}`,
          '  sub sp, sp, t1',
          ...(thr ? [] : [`  li t0, ${KFAULTS}`, '  li t1, 1', '  amoadd t2, t1, (t0)']), // every core counts faults (OS 4: the thread that kills the job does)
        ]
      : [`  li sp, ${KSTK}`, `  li t0, ${KFAULTS}`, '  lw t1, 0(t0)', '  addi t1, t1, 1', '  sw t1, 0(t0)']),
    ...curp('t0', 't1'),
    `  lw a0, ${PCB.SLOT}(t0)`,
    ...(thr
      ? [
          // one thread kills the job: it marks it, counts the fault and writes the text; the contexts of the job that no core holds end here, the others at their next interrupt
          '  call klk',
          `  lw t1, ${KSLOT.DEAD}(a0)`,
          '  bne t1, zero, kfd',
          '  li t1, 1',
          `  sw t1, ${KSLOT.DEAD}(a0)`,
          `  li t1, ${KFAULTS}`,
          '  lw t2, 0(t1)',
          '  addi t2, t2, 1',
          '  sw t2, 0(t1)',
        ]
      : []),
    `  addi t1, a0, ${KSLOT.RESULT}`,
    `  li t3, 1179075923`, // "SEGF"
    '  sw t3, 0(t1)',
    `  li t3, 1414288705`, // "AULT"
    '  sw t3, 4(t1)',
    `  addi t2, t1, ${4 * PCH_RESULT_WORDS}`,
    '  addi t1, t1, 8',
    'kfz3:',
    '  sw zero, 0(t1)',
    '  addi t1, t1, 4',
  ];
};
