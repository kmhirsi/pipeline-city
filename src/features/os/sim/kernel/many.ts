// What only a server's kernel has (places.ts, `ManyWords`). One core at a time does the kernel's work, and with many programs its walks through the tables are what the others wait for. So it keeps
// a queue of the jobs that can start, the slot of each transfer, and whether a result waits. A PC's kernel walks its short tables, and its image has none of this.

import { JobState, KSLOT, KSLOT_BYTES, OS_HEADER, OS_HEADER_BASE } from '@/core/sim/memmap';
import { PCB, RUNNING } from './layout';
import type * as places from './places';
import { RING } from './places';
import { clearLines } from './shared';
import type { PreemptCtx } from './types';

/** A job's slot goes into a ring. Any core may do it (clobbers t1 and t2). */
export const ringPut = ({ at, tail }: places.Ring, slot: string): string[] => [
  `  li t1, ${tail}`,
  '  li t2, 1',
  '  amoadd t2, t2, (t1)',
  `  andi t2, t2, ${RING - 1}`,
  '  slli t2, t2, 2',
  `  sw ${slot}, ${at}(t2)`,
];
/** A job goes back to the queue. On a PC, nothing: `krun` looks at every slot. */
export const queuePut = (many: places.ManyWords | null, slot: string): string[] =>
  many === null ? [] : ringPut(many.queue, slot);

/** `KSLOT.SEQ` of a slot that the game freed while its job waited in a server's ring: the ring still has an entry for it (`giveUpJob`). */
export const SEQ_LEFT = -1;

/** The job counter's next number, into t2 (clobbers t1). */
const nextSeq = (seqAt: number): string[] => [
  `  li t1, ${seqAt}`,
  '  lw t2, 0(t1)',
  '  addi t2, t2, 1',
  '  sw t2, 0(t1)',
];

/** The job in `slot` is whole: it gets its number in the queue, then its state changes (clobbers t1 and t2, on a server ra and a3 too). */
export const queueJob = (many: places.ManyWords | null, seqAt: number, slot: 'a0' | 'a3'): string[] =>
  many === null
    ? [
        ...nextSeq(seqAt),
        `  sw t2, ${KSLOT.SEQ}(${slot})`,
        `  li t2, ${JobState.Queued}`,
        `  sw t2, ${KSLOT.STATE}(${slot})`,
      ]
    : [...(slot === 'a3' ? [] : [`  mv a3, ${slot}`]), '  call kq_job'];

/**
 * `queueJob` on a server, the slot in a3: the job joins the ring, unless its slot is in it already (`SEQ_LEFT`). An entry more each time would fill the ring, and a job whose entry is
 * overwritten never starts. The number goes in before the state: the game marks only a queued job.
 */
export const queueJobAsm = (many: places.ManyWords | null, seqAt: number): string[] =>
  many === null
    ? []
    : [
        'kq_job:',
        ...nextSeq(seqAt),
        `  addi t1, a3, ${KSLOT.SEQ}`,
        '  amoswap t2, t2, (t1)',
        `  li t1, ${JobState.Queued}`,
        `  sw t1, ${KSLOT.STATE}(a3)`,
        '  blt t2, zero, kqj',
        ...ringPut(many.queue, 'a3'),
        'kqj:',
        '  ret',
      ];

/** `krun` on a server: the job at the head of the ring starts when a program slot is free. Its entry goes at the next look, when the job is no longer queued: one that found no room stays first. */
export const krunManyAsm = ({ queue }: places.ManyWords): string[] => [
  'krun:',
  `  lw t0, ${queue.head}(zero)`,
  'krn:',
  `  lw t3, ${RUNNING}(zero)`, // (`kidle` wants it)
  `  andi t2, t0, ${RING - 1}`,
  '  slli t2, t2, 2',
  `  lw a0, ${queue.at}(t2)`,
  '  beq a0, zero, kidle', // nothing queued
  `  lw a1, ${KSLOT.STATE}(a0)`,
  `  addi a1, a1, ${-JobState.Queued}`,
  '  beq a1, zero, krq',
  `  sw zero, ${queue.at}(t2)`,
  `  lw a1, ${KSLOT.SEQ}(a0)`,
  '  bge a1, zero, 8',
  `  sw zero, ${KSLOT.SEQ}(a0)`, // `SEQ_LEFT`: the slot has no entry any more
  '  addi t0, t0, 1',
  `  sw t0, ${queue.head}(zero)`,
  '  j krn',
  'krq:',
  `  lw a1, ${4 * OS_HEADER.PROGRAM_SLOTS}(s3)`,
  '  bge t3, a1, kidle', // every program slot is busy
  '  j kstart',
];

/** `find_slot` on a server: the low bits of a network job's key say where its slot is noted (`flowOpen`), so it walks the table only for a USB key and after a clash. */
export const flowAsm = (many: places.ManyWords | null): string[] =>
  many === null
    ? []
    : [
        '  bge a0, zero, fs0',
        `  andi t3, a0, ${RING - 1}`,
        '  slli t3, t3, 2',
        `  lw t0, ${many.flows}(t3)`,
        '  beq t0, zero, fsm',
        `  lw t2, ${KSLOT.STATE}(t0)`,
        '  beq t2, zero, fsm',
        `  lw t2, ${KSLOT.KEY}(t0)`,
        '  beq t2, a0, fshit',
        'fsm:',
        `  lw t2, ${many.clash}(zero)`,
        '  beq t2, zero, fsno',
        'fs0:',
      ];

/** The free slot a3 is now the job's with the key t0: it is noted, and a clash with a job that is still in the table too (clobbers t1 to t3). */
export const flowOpen = (many: places.ManyWords | null): string[] =>
  many === null
    ? []
    : [
        `  andi t1, t0, ${RING - 1}`,
        '  slli t1, t1, 2',
        `  lw t2, ${many.flows}(t1)`,
        `  sw a3, ${many.flows}(t1)`,
        '  beq t2, zero, nc_fl',
        `  lw t3, ${KSLOT.STATE}(t2)`,
        '  beq t3, zero, nc_fl',
        `  lw t3, ${KSLOT.KEY}(t2)`,
        '  xor t3, t3, t0',
        `  andi t3, t3, ${RING - 1}`,
        '  bne t3, zero, nc_fl',
        `  sw t2, ${many.clash}(zero)`,
        'nc_fl:',
      ];

/** The driver's search for a free slot, into a0: the first one (the walk ends where the queue does). */
export const freeSlotMany = (): string[] => [
  'nc_as:',
  `  lw t2, ${KSLOT.STATE}(t0)`,
  '  beq t2, zero, nc_af',
  `  addi t0, t0, ${KSLOT_BYTES}`,
  '  bne t0, t1, nc_as',
  '  j nc_drop',
  'nc_af:',
  '  mv a0, t0',
];

/** The driver's next result to send: a3 = the job's slot, t2 = its key; `nc_out` when there is none. */
export const nextResultMany = ({ done }: places.ManyWords): string[] => [
  `  lw t2, ${done.head}(zero)`,
  `  andi t3, t2, ${RING - 1}`,
  '  slli t3, t3, 2',
  `  lw a3, ${done.at}(t3)`,
  '  beq a3, zero, nc_out',
  `  sw zero, ${done.at}(t3)`,
  '  addi t2, t2, 1',
  `  sw t2, ${done.head}(zero)`,
  `  lw t2, ${KSLOT.STATE}(a3)`,
  `  addi t2, t2, ${-JobState.Result}`,
  '  bne t2, zero, nc_sp', // the machine's owner took it away
  `  lw t2, ${KSLOT.KEY}(a3)`,
];

/**
 * OS 4 at the start of a job: `s2` contexts are its own, or `kst_full` when fewer are free (clobbers t0 to t2). A job of one thread may use all the program slots. A job of several needs a logical
 * core for each: its threads wait for each other at their barriers, and one with no core makes the others turn for nothing. With none in use, the look of the scheduler is short again.
 */
export const takeContextsAsm = (many: places.ManyWords): string[] => [
  `  li t1, ${many.used}`,
  '  lw t2, 0(t1)',
  '  bne t2, zero, 8',
  `  sw zero, ${many.top}(zero)`,
  '  slti t0, s2, 2',
  '  xori t0, t0, 1',
  '  slli t0, t0, 4', // a job of several threads: THREAD_SLOTS
  `  lw t0, ${OS_HEADER_BASE + 4 * OS_HEADER.PROGRAM_SLOTS}(t0)`,
  '  sub t0, t0, t2',
  '  blt t0, s2, kst_full',
  '  amoadd t0, s2, (t1)',
];
/** One context fewer is in use (clobbers `a` and `b`). */
export const contextFreed = (many: places.ManyWords | null, a: string, b: string): string[] =>
  many === null ? [] : [`  li ${a}, ${many.used}`, `  li ${b}, -1`, `  amoadd ${b}, ${b}, (${a})`];

/**
 * A 16K block is to be cleared for a program: that is long, and many cores want the lock, so the core gives it back first (ra = 0 from here on). Only when the job has one thread: another one
 * could touch the same 16K, find no block there and take a second one. (Clobbers t0 and t1.)
 */
export const freeTheLockAsm = ({ at, thr, curpf, unlockIn }: PreemptCtx): string[] =>
  at.many === null
    ? []
    : [
        ...(thr
          ? [
              ...curpf('t1'),
              `  lw t1, ${PCB.SLOT}(t1)`,
              `  lw t1, ${KSLOT.LIVE}(t1)`,
              '  addi t1, t1, -1',
              '  bne t1, zero, kbzl',
            ]
          : []),
        ...unlockIn('t0'),
        '  li ra, 0',
        'kbzl:',
      ];

/** At boot: the rings and the notes of the transfers are empty (clobbers t0 and t1). */
export const clearManyAsm = (many: places.ManyWords | null): string[] =>
  many === null
    ? []
    : [`  li t0, ${many.queue.at}`, `  li t1, ${many.flows + 4 * RING}`, ...clearLines('kmz1', 't0', 't1')];
