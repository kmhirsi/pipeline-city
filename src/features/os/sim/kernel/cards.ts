// The driver of the cards (src/features/os/OS.md "One card, one job"): a GPU or an NPU works for one job at a time. The first time a program touches a card the MMU stops it (`VmFault.Card`) and the kernel
// gives it the card, or lets it sleep until the job that has it ends. The end of a job, killed or not, resets the card before the next one gets it, and closes the job's side of the TPM.

import {
  CardCmd,
  GPU_BASE,
  GPU_REG,
  GPU_STRIDE,
  INTC_BASE,
  INTC_REG,
  IRQ,
  KSLOT,
  MMU_REG,
  NPU_BASE,
  NPU_STRIDE,
  TIMER_BASE,
  TIMER_REG,
  TPM_BASE,
  TPM_REG,
  VmFault,
} from '@/core/sim/memmap';
import { CARDS2, CARD_WAITS, LOCK, PCB, POOL, POOL3, ofSet } from './layout';
import type { Places } from './places';
import type { PreemptCtx } from './types';

const { CMD, OWNER } = GPU_REG;
const TPM_CLOSE = TPM_BASE + TPM_REG.CLOSE;

/** The four ports of a kind of card, reset (clobbers t0 to t2, t1 = `CardCmd.Reset`). */
const resetPorts = (label: string, base: number, stride: number): string[] => [
  `  li t0, ${base + CMD}`,
  `  li t2, ${base + 4 * stride + CMD}`,
  `${label}:`,
  '  sw t1, 0(t0)',
  `  li t3, ${stride}`,
  '  add t0, t0, t3',
  `  bne t0, t2, ${label}`,
];

/** OS 1 kills a job (clobbers t0 to t3): it has no MMU to tell which card the job used, and runs nothing else, so it resets them all. */
export const resetCards1: readonly string[] = [
  `  li t1, ${CardCmd.Reset}`,
  ...resetPorts('kcrg', GPU_BASE, GPU_STRIDE),
  ...resetPorts('kcrn', NPU_BASE, NPU_STRIDE),
  '  li t1, -1',
  `  li t0, ${TPM_CLOSE}`,
  '  sw t1, 0(t0)',
];

/** Where the page-fault handler of a core of OS 2 finds its things. */
interface Card2Spec {
  tag: string;
  tbl: number;
  /** The word with the job's slot. */
  cur: number;
  smp: boolean;
  core: 0 | 1;
  /** Where the program goes on. */
  out: string;
}

/**
 * OS 2, two cores: this core sleeps until the other one says that its job has ended (an IPI; t1 = the card is kept). `POOL.WAIT` says so to the other core, whose job may wait for memory that this one
 * has. The IPI line is cleared before the look at the card, so one that comes after it wakes the core at once.
 */
const wait2 = ({ tag, core }: Card2Spec): string[] => [
  `  li t2, ${INTC_BASE}`,
  `  li t3, ${1 << IRQ.IPI}`,
  `  sw t3, ${INTC_REG.MASK}(t2)`,
  `kcw${tag}:`,
  `  sw t3, ${INTC_REG.ACK}(t2)`,
  `kcl${tag}:`,
  `  li t0, ${LOCK}`,
  '  li t4, 1',
  '  amoswap t4, t4, (t0)',
  `  bne t4, zero, kcl${tag}`,
  `  lw t4, ${OWNER}(t1)`,
  `  sw t4, ${POOL.WAIT + 4 * core}(zero)`,
  `  beq t4, zero, kcg${tag}`,
  `  sw zero, ${LOCK}(zero)`,
  `  sw t3, ${INTC_REG.PARK}(t2)`,
  `  j kcw${tag}`,
  `kcg${tag}:`,
];

/** The job's time limit starts again: what it waited for the card is not its own time. */
const timeAgain = (cur: number): string[] => [
  `  lw t3, ${cur}(zero)`,
  `  lw t3, ${KSLOT.LIMIT}(t3)`,
  `  li t4, ${TIMER_BASE}`,
  `  sw t3, ${TIMER_REG.INTERVAL}(t4)`,
  `  li t3, ${1 << IRQ.TIMER}`,
  `  sw t3, ${INTC_REG.ACK}(t2)`,
  `  sw t3, ${INTC_REG.MASK}(t2)`,
];

/** OS 2, in the page-fault handler (t0 = `MMU_BASE`, t1 = the cause, not a missing page): the program gets the card it touched. A job has one card: one that asks for a second is killed, so two never wait for each other. */
export const cardFault2 = (o: Card2Spec): string[] => {
  const mine = CARDS2 + 4 * o.core;
  return [
    `  addi t1, t1, ${-VmFault.Card}`,
    '  bne t1, zero, kpkill',
    `  lw t1, ${MMU_REG.FAULT_CARD}(t0)`,
    `  lw t2, ${mine}(zero)`,
    `  beq t2, t1, 8`,
    '  bne t2, zero, kpkill',
    ...(o.smp ? wait2(o) : []),
    `  li t0, ${o.tbl}`,
    `  sw t0, ${OWNER}(t1)`,
    `  sw t1, ${mine}(zero)`,
    ...(o.smp ? [`  sw zero, ${LOCK}(zero)`, ...timeAgain(o.cur)] : []),
    `  j ${o.out}`,
  ];
};

/** OS 2: the job of `core` has ended (clobbers t0 to t2; on two cores the caller has the lock). */
export const cardRelease2 = ({ smp, core, tbl }: Pick<Card2Spec, 'smp' | 'core' | 'tbl'>): string[] => [
  `  li t0, ${TPM_CLOSE}`,
  `  li t1, ${tbl}`,
  '  sw t1, 0(t0)',
  `  lw t0, ${CARDS2 + 4 * core}(zero)`,
  `  beq t0, zero, kcx${core}`,
  `  sw zero, ${CARDS2 + 4 * core}(zero)`,
  `  li t1, ${CardCmd.Reset}`,
  `  sw t1, ${CMD}(t0)`,
  `  sw zero, ${OWNER}(t0)`,
  ...(smp
    ? [
        `  lw t1, ${POOL.WAIT + 4 * (1 - core)}(zero)`,
        `  beq t1, zero, kcx${core}`,
        `  li t0, ${INTC_BASE}`,
        `  li t1, ${1 << (1 - core)}`,
        `  sw t1, ${INTC_REG.IPI}(t0)`,
      ]
    : []),
  `kcx${core}:`,
];

/**
 * OS 3 and up, in the page-fault handler (t0 = `MMU_BASE`, t1 = the cause, not a missing page): the program gets the card it touched, or waits for it as one waits for memory (`kpwait`, t4 = 0: not for
 * memory). A job has one card, by its set of page tables (`Places.cardOf`); one that asks for a second is killed.
 */
export const cardFault3 = ({ at, curpf, lock }: PreemptCtx): string[] => [
  'kcard:',
  `  addi t1, t1, ${-VmFault.Card}`,
  '  bne t1, zero, kpkill',
  ...lock,
  `  lw t1, ${MMU_REG.FAULT_CARD}(t0)`,
  ...curpf('t0'),
  `  lw t2, ${PCB.TABLE}(t0)`,
  '  srli t3, t2, 8',
  `  lw t4, ${ofSet(at.cardOf)}(t3)`,
  '  beq t4, t1, kcg',
  '  bne t4, zero, kpw4', // (gives the lock back, and `kfault`)
  `  lw t4, ${OWNER}(t1)`,
  '  beq t4, zero, kcg',
  '  li t4, 1',
  `  sw t4, ${CARD_WAITS}(zero)`,
  '  li t4, 0',
  '  j kpwait',
  'kcg:',
  `  sw t2, ${OWNER}(t1)`,
  `  sw t1, ${ofSet(at.cardOf)}(t3)`,
  '  j kpret',
];

/** OS 3 and up, `kfreeown` with the lock: the job with the tables a1 (t2 = a1 >> 8, see `ofSet`) has ended (clobbers t3 and t4). Those who wait for its card are woken with those who wait for memory (`kmwake`); when nobody waits, no core is disturbed. */
export const cardRelease3 = (at: Places): string[] => [
  `  li t3, ${TPM_CLOSE}`,
  '  sw a1, 0(t3)',
  `  lw t3, ${ofSet(at.cardOf)}(t2)`,
  '  beq t3, zero, kcx',
  `  sw zero, ${ofSet(at.cardOf)}(t2)`,
  `  li t4, ${CardCmd.Reset}`,
  `  sw t4, ${CMD}(t3)`,
  `  sw zero, ${OWNER}(t3)`,
  `  lw t4, ${CARD_WAITS}(zero)`,
  `  sw zero, ${CARD_WAITS}(zero)`,
  `  lw t3, ${POOL3.WAITS}(zero)`,
  '  add t4, t4, t3',
  `  sw t4, ${POOL3.WAITS}(zero)`, // (1 when only cards are waited for: one core is enough)
  'kcx:',
];
