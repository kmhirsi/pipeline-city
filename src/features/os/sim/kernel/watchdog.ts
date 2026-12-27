// The watchdog of OS 1 and OS 2 (src/features/os/OS.md "The watchdog"): a job runs to its end there, so the interval timer measures it, and its interrupt ends the job. OS 3 and 4 count slices (`preempt.irq.ts`).

import {
  INTC_BASE,
  INTC_REG,
  IRQ,
  KERNEL_TIMER,
  KSLOT,
  MPU_BASE,
  MPU_REG,
  TIMER_BASE,
  TIMER_REG,
} from '@/core/sim/memmap';
import { KFAULTS, KFAULT_LATE } from './layout';

const TIMER_LINE = 1 << IRQ.TIMER;

/** Once on each core: the vector of the timer's interrupt, the only line the core takes while a job runs (clobbers t0; t2 = `INTC_BASE` after it). */
export const watchVector: readonly string[] = [
  `  li t2, ${INTC_BASE}`,
  `  li t0, ${KERNEL_TIMER}`,
  `  sw t0, ${INTC_REG.VECTOR}(t2)`,
];

/** Before a job starts: the timer counts its limit, and interrupts come on. `cur` is the word with its slot (clobbers t1 and t2). A limit of 0 leaves the timer off. */
export const watchStart = (cur: number): string[] => [
  `  lw t1, ${cur}(zero)`,
  `  lw t1, ${KSLOT.LIMIT}(t1)`,
  `  li t2, ${TIMER_BASE}`,
  `  sw t1, ${TIMER_REG.INTERVAL}(t2)`,
  `  li t2, ${INTC_BASE}`,
  `  li t1, ${TIMER_LINE}`,
  `  sw t1, ${INTC_REG.MASK}(t2)`,
  `  sw t1, ${INTC_REG.ACK}(t2)`, // the timer may have gone off since the last job
  '  li t1, 1',
  `  sw t1, ${INTC_REG.CTRL}(t2)`,
];

/** The first thing at the end of a job: no interrupt from here on (t2 = `INTC_BASE` after it). */
export const watchStop: readonly string[] = [`  li t2, ${INTC_BASE}`, `  sw zero, ${INTC_REG.CTRL}(t2)`];

/**
 * `ktimeout`: the job ran past its limit. It is counted, then it ends as a job that broke a rule does: falls into `kfault`. Nothing of the job is saved, so the handler needs no register of it;
 * OS 1 first takes the protection off, which would refuse the kernel's stores.
 */
export const ktimeoutAsm = ({ paged, smp }: { paged: boolean; smp: boolean }): string[] => [
  'ktimeout:',
  ...(paged ? [] : [`  li t2, ${MPU_BASE}`, `  sw zero, ${MPU_REG.ENABLE}(t2)`]),
  `  li t0, ${KFAULTS}`,
  `  li t1, ${KFAULT_LATE}`,
  ...(smp ? ['  amoadd t2, t1, (t0)'] : ['  lw t2, 0(t0)', '  add t2, t2, t1', '  sw t2, 0(t0)']),
];
