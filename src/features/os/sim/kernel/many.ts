// What only a server's kernel has (places.ts, `ManyWords`). One core at a time does the kernel's work, and with many programs its walks through the tables are what the others wait for. So it keeps
// a queue of the jobs that can start, the slot of each transfer, and whether a result waits. A PC's kernel walks its short tables, and its image has none of this.

import { INTC_BASE, INTC_REG, JobState, KSLOT, KSLOT_BYTES, OS_HEADER, OS_HEADER_BASE } from '@/core/sim/memmap';
import { IDLE, PCB, PCBS, RUNNING } from './layout';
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
/** A job joins the queue. On a PC, nothing: `krun` looks at every slot. */
export const queuePut = (many: places.ManyWords | null, slot: string): string[] =>
  many === null ? [] : ringPut(many.queue, slot);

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

/** Wakes as many idle cores as the job has threads (s2), and no more: each takes the big lock for its look (clobbers t2 to t4 and s2). */
export const wakeSome = (tag: string): string[] => [
  `  lw t2, ${IDLE}(zero)`,
  `  beq t2, zero, ${tag}`,
  '  mv t4, t2',
  `${tag}1:`,
  '  addi t3, t4, -1',
  '  and t4, t4, t3', // without the lowest of them
  '  addi s2, s2, -1',
  '  beq t4, zero, 8',
  `  bne s2, zero, ${tag}1`,
  '  sub t2, t2, t4',
  `  li t3, ${INTC_BASE}`,
  `  sw t2, ${INTC_REG.IPI}(t3)`,
  `${tag}:`,
];

/**
 * OS 4 at the start of a job: `s2` contexts are its own, or `kst_full` when fewer are free (clobbers t0 and t1). There are as many as the program slots of this machine, so with eight logical cores
 * a job of eight threads runs alone, as on a PC: two of them would wait at their barriers for threads that have no core, and never end. With none in use, the look of the scheduler is short again.
 */
export const takeContextsAsm = (many: places.ManyWords): string[] => [
  `  lw t1, ${many.used}(zero)`,
  `  li t0, ${PCBS}`,
  '  bne t1, zero, 8',
  `  sw t0, ${many.top}(zero)`,
  `  lw t0, ${OS_HEADER_BASE + 4 * OS_HEADER.PROGRAM_SLOTS}(zero)`,
  '  sub t0, t0, t1',
  '  blt t0, s2, kst_full',
  `  li t1, ${many.used}`,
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
