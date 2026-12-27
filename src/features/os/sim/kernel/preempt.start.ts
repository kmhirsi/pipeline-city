// The preemptive kernel: the start of a job, its tables and its image (`kstart`).

import { INTC_BASE, INTC_REG, KSLOT } from '@/core/sim/memmap';
import { FAULT_RUNS, POOL3, REQUEUED, RUNNING, SETS_AT, SET_LOW, SET_OS, SET_OWNERS, TABLE_SETS } from './layout';
import { clearPage, clearRow } from './shared';
import type { PreemptCtx } from './types';

/** The free 16K blocks a job must find when others run. */
const MIN_BLOCKS = 3;
/** The entry of the program's first page in the set's low table. */
const IMAGE = SET_LOW + 4 * 16;

/** `kstart`: a0 = the slot. The size and the owner number of the program, and whether there is room for it. */
const takeAsm = (ctx: PreemptCtx): string[] => {
  const { KD, K, lockIn } = ctx;
  return [
    'kstart:',
    `  sw a0, ${K + 4}(zero)`,
    `  lw t0, ${KSLOT.LEN}(a0)`,
    '  slli t0, t0, 2',
    '  addi t0, t0, 255',
    '  srli t0, t0, 8', // its pages
    '  slli t0, t0, 2',
    `  sw t0, ${K + 8}(zero)`,
    `  li t1, ${KD}`,
    '  sub t1, a0, t1',
    '  srli t1, t1, 6',
    '  addi t1, t1, 1',
    `  sw t1, ${K + 12}(zero)`, // the owner
    '  slli t2, t1, 2',
    `  li t3, ${FAULT_RUNS - 4}`,
    '  add t2, t2, t3',
    '  sw zero, 0(t2)', // no page fault yet
    `  li t2, ${INTC_BASE}`,
    `  sw zero, ${INTC_REG.CTRL}(t2)`,
    ...lockIn('kst_k', ['t0', 't1', 't2']), // the frame map is taken in one go (a page fault would take frames too)
    // with other jobs running, a job waits for room: when the memory runs out in the middle of the jobs that run, they have to wait for each other
    `  lw t0, ${RUNNING}(zero)`,
    '  beq t0, zero, kst_m',
    `  lw t0, ${KSLOT.DEAD}(a0)`,
    `  addi t0, t0, ${-REQUEUED}`,
    '  beq t0, zero, kst_no', // it had to give its memory back once: it starts when it is alone
    `  lw t0, ${POOL3.FREE}(zero)`,
    `  addi t0, t0, ${-MIN_BLOCKS}`,
    '  blt t0, zero, kst_no',
  ];
};

/** `kstart`, with the lock: a free set of page tables, without the last program's pages. */
const tablesAsm = (ctx: PreemptCtx): string[] => {
  const { K } = ctx;
  return [
    'kst_m:',
    `  li t0, ${SET_OWNERS}`,
    `  li t1, ${SET_OWNERS + 4 * TABLE_SETS}`,
    'kst_s:', // a free set of tables
    '  beq t0, t1, kst_no',
    '  lw t2, 0(t0)',
    '  addi t0, t0, 4',
    '  bne t2, zero, kst_s',
    `  lw t1, ${K + 12}(zero)`,
    '  sw t1, -4(t0)',
    `  addi t0, t0, ${-SET_OWNERS - 4}`,
    '  slli t0, t0, 8',
    `  li t1, ${SETS_AT}`,
    '  add t0, t0, t1',
    `  sw t0, ${K + 16}(zero)`,
    ...clearRow('t0', IMAGE, 12), // the last program's pages
    `  addi s2, t0, ${IMAGE}`,
    `  lw t1, ${K + 8}(zero)`,
    '  add t1, t1, s2',
    `  sw t1, ${K + 20}(zero)`,
  ];
};

/** `kstart`: a frame for each page of the program; without enough of them the job stays queued. */
const framesAsm = (ctx: PreemptCtx): string[] => {
  const { K, unlockIn } = ctx;
  return [
    'kst_i:',
    `  lw t1, ${K + 20}(zero)`,
    '  beq s2, t1, kst_id',
    `  lw a0, ${K + 12}(zero)`,
    '  call kalloc',
    '  beq a0, zero, kst_fail',
    '  slli t0, a0, 8',
    '  addi t0, t0, 7', // read, write, run
    '  sw t0, 0(s2)',
    '  addi s2, s2, 4',
    '  j kst_i',
    'kst_no:',
    ...unlockIn('t0'),
    '  j kst_q',
    'kst_fail:', // not enough memory: give back what was taken, the job stays queued
    ...unlockIn('t0'),
    'kst_full:',
    `  lw t1, ${K + 12}(zero)`,
    `  lw a1, ${K + 16}(zero)`,
    '  call kfreeown',
    'kst_q:',
    `  li t2, ${INTC_BASE}`,
    '  li t0, 1',
    `  sw t0, ${INTC_REG.CTRL}(t2)`,
    `  lw t3, ${RUNNING}(zero)`, // it is tried again when a job has ended
    '  j kidle',
    'kst_id:',
    ...unlockIn('t0'),
    `  li t2, ${INTC_BASE}`,
    '  li t0, 1',
    `  sw t0, ${INTC_REG.CTRL}(t2)`, // the rest may be interrupted
  ];
};

/** `kstart`: the first level table and the stack's pages, then the program from the spool into its frames. The first touch of the heap gives it a block or its table. */
const loadAsm = (ctx: PreemptCtx): string[] => {
  const { K } = ctx;
  return [
    `  lw t0, ${K + 16}(zero)`,
    ...clearPage('t0'),
    `  addi t1, t0, ${SET_LOW + 1}`,
    '  sw t1, 0(t0)',
    `  addi t1, t0, ${SET_OS + 1}`,
    '  sw t1, 12(t0)',
    ...clearRow('t0', SET_OS + 4 * 48, 4), // the stack
    `  addi s2, t0, ${IMAGE}`,
    `  lw t0, ${K + 4}(zero)`,
    `  lw a1, ${KSLOT.LBA}(t0)`,
    '  mv a0, s1', // (the drive is the same for every block of the program: blk_read keeps a0)
    '  call spool_port',
    'kst_l:', // read the program from the spool, page by page
    '  lw a2, 0(s2)',
    '  srli a2, a2, 8',
    '  slli a2, a2, 8',
    '  call blk_read',
    '  addi a1, a1, 1',
    '  addi s2, s2, 4',
    `  lw t0, ${K + 20}(zero)`,
    '  bne s2, t0, kst_l',
  ];
};

/** `preemptive`: the start of a job up to its context (`kstRunAsm`). */
export const kstartAsm = (ctx: PreemptCtx): string[] => [
  ...takeAsm(ctx),
  ...tablesAsm(ctx),
  ...framesAsm(ctx),
  ...loadAsm(ctx),
];
