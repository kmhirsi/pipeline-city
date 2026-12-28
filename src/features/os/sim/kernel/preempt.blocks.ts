// The preemptive kernel's pool of big blocks: the RAM above its own tables in blocks of 16K, which one level 1 entry maps as one large page. `blocks.ts` is the same idea for OS 2.
// A program gets a block at its first touch of a 16K part of its heap; the end of the job gives them back, and the kernel clears them when it has time. The small frames can take one over.

import { INTC_BASE, INTC_REG, PteBit } from '@/core/sim/memmap';
import {
  BLOCK_TABLE_PRE,
  FMAP,
  FMAP_FIRST,
  FRAMES_PER_BLOCK,
  FREE_BLOCK_FRAME,
  HINT,
  IDLE,
  JOB_BLOCKS,
  KWORK,
  NFRAMES,
  POOL3,
  RUNNING,
} from './layout';
import { freeTheLockAsm } from './many';
import type { Places } from './places';
import { clearLines, idleJobCores } from './shared';
import type { PreemptCtx } from './types';

/** A block's word: free and clean, free with an old program's data in it, given to the small frames, being cleared; or a job has it: the word of the block the job took before it, `Last` for none. */
const PreBlock = { Clean: 0, Dirty: 1, Last: 2, Small: 3, Cleaning: 4 } as const;
const BLOCK_SIZE = 256 * FRAMES_PER_BLOCK;
/** Bytes the kernel clears at once with the lock held. */
const CLEAN_STEP = 1024;

/** `kmark` marks every frame-map word of a block: t0 = the block's word, t2 = the value, t1 = where to go back to. t0 ends as the first of the frame-map words. */
const markFrames3 = (): string[] => [
  'kmark:',
  `  addi t0, t0, ${-BLOCK_TABLE_PRE}`,
  '  slli t0, t0, 6',
  '  addi t0, t0, 32767',
  `  addi t0, t0, ${FMAP - 32_767}`,
  ...Array.from({ length: FRAMES_PER_BLOCK / 4 }, (_, k) => `  fill t2, ${16 * k}(t0)`),
  '  jalr zero, t1, 0',
];

/** At boot, after the frame map (`NFRAMES` is set, s0-s3 are free): the blocks the machine has, all to be cleared. */
export const poolInit3 = (at: Places): string[] => [
  `  li t1, ${BLOCK_TABLE_PRE + (at.poolFirstFrame >> 4)}`,
  `  sw t1, ${POOL3.FIRST}(zero)`,
  `  sw t1, ${POOL3.CLEAN}(zero)`,
  `  lw s3, ${NFRAMES}(zero)`,
  '  srli s3, s3, 6',
  '  slli s3, s3, 2',
  `  addi s3, s3, ${BLOCK_TABLE_PRE}`,
  `  sw s3, ${POOL3.END}(zero)`,
  '  sub t2, s3, t1',
  '  srli t2, t2, 2',
  `  sw t2, ${POOL3.FREE}(zero)`,
  '  mv t3, t1',
  'kbi1:',
  `  li t2, ${PreBlock.Dirty}`,
  '  sw t2, 0(t3)',
  '  mv t0, t3',
  `  li t2, ${FREE_BLOCK_FRAME}`,
  '  la t1, kbi2',
  '  j kmark',
  'kbi2:',
  '  addi t3, t3, 4',
  '  blt t3, s3, kbi1',
];

/** `takeBlock3`: the block, to t0, a clean one (ra = 0) if there is one; `kbno` when there is none. */
const findBlockAsm = (ctx: PreemptCtx): string[] => [
  '  li ra, 0', // a dirty block
  `  lw t2, ${POOL3.FIRST}(zero)`,
  `  lw t0, ${POOL3.END}(zero)`,
  'kbs:',
  '  beq t0, t2, kbd',
  '  addi t0, t0, -4',
  '  lw a0, 0(t0)',
  '  beq a0, zero, kbc',
  `  addi a0, a0, ${-PreBlock.Dirty}`,
  '  bne a0, zero, kbs',
  '  mv ra, t0',
  ...(ctx.at.many === null ? [] : [`  lw a0, ${ctx.at.many.clean}(zero)`, '  beq a0, zero, kbd']), // the last look found none clean, and none was cleared since
  '  j kbs',
  'kbc:', // a clean block
  '  li ra, 0',
  '  j kbt',
  'kbd:',
  ...(ctx.at.many === null ? [] : [`  sw zero, ${ctx.at.many.clean}(zero)`]),
  '  beq ra, zero, kbno',
  '  addi a0, t1, -128',
  '  blt a0, zero, kbno', // the heap: clearing 16K for it would cost more than a few small pages
  '  mv t0, ra',
];

/**
 * In the page-fault handler, with the lock: a 16K part of the program's space has no table (t4 = its level 1 entry, t1 = the page, t3 = the job's slot). It gets a block, a clean one if there is
 * one; the heap below 64K takes a clean one only. Ends at `kpret`, or falls through with t1, t3 and t4 kept when there is none.
 */
export const takeBlock3 = (ctx: PreemptCtx): string[] => [
  ...findBlockAsm(ctx),
  'kbt:', // block t0 (ra: 0 when it is clean) goes first in the job's list
  '  slli a0, t3, 2',
  `  lw t2, ${JOB_BLOCKS}(a0)`,
  '  bne t2, zero, 8',
  `  li t2, ${PreBlock.Last}`,
  '  sw t2, 0(t0)',
  `  sw t0, ${JOB_BLOCKS}(a0)`,
  `  lw t2, ${POOL3.FREE}(zero)`,
  '  addi t2, t2, -1',
  `  sw t2, ${POOL3.FREE}(zero)`,
  `  addi a0, t0, ${-BLOCK_TABLE_PRE}`,
  '  slli a0, a0, 12', // its address
  '  addi t2, t3, 257', // the job's own memory, as its small pages
  '  la t1, kbt1',
  '  j kmark',
  'kbt1:',
  '  mv t2, a0',
  `  addi t3, t2, ${PteBit.Valid | PteBit.Write | PteBit.Large}`,
  '  beq ra, zero, kbm',
  ...freeTheLockAsm(ctx),
  `  li t0, ${BLOCK_SIZE}`,
  '  add t0, t0, t2',
  ...clearLines('kbz', 't2', 't0'),
  ...(ctx.at.many === null ? [] : ['  bne ra, zero, kbm', '  sw t3, 0(t4)', '  j kprx']),
  'kbm:',
  '  sw t3, 0(t4)',
  '  j kpret',
  'kbno:',
];

/** The end of a job (t1 = its owner number x 4): its blocks go back, to be cleared. Clobbers t0, t2, t3 and s2. */
export const freeBlocks3 = (): string[] => [
  `  lw t2, ${JOB_BLOCKS - 4}(t1)`,
  '  beq t2, zero, kfb0',
  `  sw zero, ${JOB_BLOCKS - 4}(t1)`,
  'kfb1:',
  '  lw t3, 0(t2)', // the one it took before
  `  li t0, ${PreBlock.Dirty}`,
  '  sw t0, 0(t2)',
  `  lw t0, ${POOL3.FREE}(zero)`,
  '  addi t0, t0, 1',
  `  sw t0, ${POOL3.FREE}(zero)`,
  '  mv t0, t2',
  `  li t2, ${FREE_BLOCK_FRAME}`,
  '  mv s2, t1',
  '  la t1, kfb2',
  '  j kmark',
  'kfb2:',
  '  mv t1, s2',
  '  mv t2, t3',
  '  srli t3, t3, 2',
  '  bne t3, zero, kfb1',
  `  lw t2, ${POOL3.FIRST}(zero)`,
  `  sw t2, ${POOL3.CLEAN}(zero)`, // there is something to clear
  'kfb0:',
];

/** `ksplit`, with the lock and no small frame free: a free block becomes 64 of them. t0 is 0 when there is no block either (clobbers t1 and t2). */
export const splitBlock3 = ({ FREE }: PreemptCtx): string[] => [
  'ksplit:',
  `  lw t0, ${POOL3.FIRST}(zero)`,
  `  lw t1, ${POOL3.END}(zero)`,
  'ksp1:',
  '  beq t0, t1, kspn',
  '  lw t2, 0(t0)',
  '  addi t0, t0, 4',
  `  sltiu t2, t2, ${PreBlock.Dirty + 1}`,
  '  beq t2, zero, ksp1',
  '  addi t0, t0, -4',
  `  li t2, ${PreBlock.Small}`,
  '  sw t2, 0(t0)',
  '  li t2, 0',
  '  la t1, ksp2',
  '  j kmark',
  'ksp2:',
  `  sw t0, ${HINT}(zero)`,
  `  sw t0, ${POOL3.SPLIT}(zero)`,
  `  li t1, ${FRAMES_PER_BLOCK}`,
  `  sw t1, ${FREE}(zero)`,
  `  lw t1, ${POOL3.FREE}(zero)`,
  '  addi t1, t1, -1',
  `  sw t1, ${POOL3.FREE}(zero)`,
  '  ret',
  'kspn:',
  '  li t0, 0',
  '  ret',
  ...markFrames3(),
];

/** `clearAhead3`: the block to go on with: t0 = where in it. With none to clear, `kcax`. */
const nextDirtyAsm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, at, lock, lockIn, unlockIn } = ctx;
  return [
    'kcai:', // before each piece: a core that was idle may have been woken since, and another program may wait for this one
    ...(smp ? [`  lw t2, ${IDLE}(zero)`, ...(thr && at.many === null ? idleJobCores : []), '  bne t2, zero, kca'] : []),
    `  lw t2, ${POOL3.WAITS}(zero)`,
    '  bne t2, zero, kca', // a program waits for a block
    '  bne t3, zero, kyield', // the processor is the programs'
    'kca:',
    `  lw t0, ${POOL3.AT}(zero)`,
    '  bne t0, zero, kcac', // go on with the block it was at
    `  li a0, ${INTC_BASE}`,
    `  sw zero, ${INTC_REG.CTRL}(a0)`,
    ...(at.many === null ? lockIn('kcal', ['t0', 't1', 't2']) : [...lock, `  lw t3, ${RUNNING}(zero)`]),
    `  lw s2, ${POOL3.CLEAN}(zero)`, // the first block that may be dirty
    `  lw t4, ${POOL3.END}(zero)`,
    'kcaf:',
    '  beq s2, t4, kcab',
    '  lw t0, 0(s2)',
    `  addi t0, t0, ${-PreBlock.Dirty}`,
    '  beq t0, zero, kcat',
    '  addi s2, s2, 4',
    '  j kcaf',
    'kcat:', // the kernel's until it is clean
    `  li t0, ${PreBlock.Cleaning}`,
    '  sw t0, 0(s2)',
    `  addi t0, s2, ${-BLOCK_TABLE_PRE}`,
    '  slli t0, t0, 12',
    `  sw t0, ${POOL3.AT}(zero)`,
    'kcab:',
    `  sw s2, ${POOL3.CLEAN}(zero)`,
    ...unlockIn('t1'),
    '  li t1, 1',
    `  sw t1, ${INTC_REG.CTRL}(a0)`,
    '  beq s2, t4, kcax', // every block is clean or in use
  ];
};

/** `clearAhead3`: clears the piece at t0, and goes on until there is work for the kernel. */
const clearPieceAsm = (ctx: PreemptCtx): string[] => {
  const { lock, unlock } = ctx;
  return [
    'kcac:',
    '  mv t2, t0',
    `  addi t1, t2, ${CLEAN_STEP}`,
    ...clearLines('kcaz', 't2', 't1'),
    `  addi t0, t0, ${CLEAN_STEP}`,
    `  andi t1, t0, ${BLOCK_SIZE - 1}`,
    '  bne t1, zero, kcan',
    // the block is clean: a program that waits for memory can have it
    '  srli s2, t0, 12',
    `  addi s2, s2, ${BLOCK_TABLE_PRE - 4}`,
    `  li a0, ${INTC_BASE}`,
    `  sw zero, ${INTC_REG.CTRL}(a0)`,
    ...lock,
    '  sw zero, 0(s2)',
    ...(ctx.at.many === null ? [] : [`  sw s2, ${ctx.at.many.clean}(zero)`]),
    `  sw zero, ${POOL3.AT}(zero)`,
    '  call kmwake',
    ...unlock,
    '  li t1, 1',
    `  sw t1, ${INTC_REG.CTRL}(a0)`,
    `  lw t3, ${RUNNING}(zero)`,
    '  li t0, 0',
    'kcan:',
    `  sw t0, ${POOL3.AT}(zero)`,
    `  lw t0, ${KWORK}(zero)`,
    '  beq t0, zero, kcai',
    '  j kloop',
  ];
};

/** `clearAhead3`: no block is dirty. When nothing runs, every small frame is free: the blocks that became small frames are blocks again. */
const joinBlocksAsm = ({ FREE }: PreemptCtx): string[] => [
  'kcax:',
  '  bne t3, zero, kyield',
  `  lw t0, ${POOL3.SPLIT}(zero)`,
  '  beq t0, zero, kloop',
  `  sw zero, ${POOL3.SPLIT}(zero)`,
  `  lw s2, ${POOL3.FIRST}(zero)`,
  `  sw s2, ${POOL3.CLEAN}(zero)`,
  `  li t2, ${FREE_BLOCK_FRAME}`,
  'kcs1:',
  '  lw t0, 0(s2)',
  `  addi t0, t0, ${-PreBlock.Small}`,
  '  bne t0, zero, kcs2',
  '  mv t0, s2',
  '  la t1, kcs3',
  '  j kmark',
  'kcs3:',
  `  li t0, ${PreBlock.Dirty}`,
  '  sw t0, 0(s2)',
  `  lw t0, ${POOL3.FREE}(zero)`,
  '  addi t0, t0, 1',
  `  sw t0, ${POOL3.FREE}(zero)`,
  `  lw t0, ${FREE}(zero)`,
  `  addi t0, t0, ${-FRAMES_PER_BLOCK}`,
  `  sw t0, ${FREE}(zero)`,
  'kcs2:',
  '  addi s2, s2, 4',
  '  bne s2, t4, kcs1',
  `  li t0, ${FMAP_FIRST}`,
  `  sw t0, ${HINT}(zero)`,
  '  j kloop',
];

/** The kernel has a processor and nothing to do: it clears free blocks for the next programs, a piece at a time, until there is work for it (`KWORK`) or none is left. t3 = the jobs that run. */
export const clearAhead3 = (ctx: PreemptCtx): string[] => [
  ...nextDirtyAsm(ctx),
  ...clearPieceAsm(ctx),
  ...joinBlocksAsm(ctx),
];
