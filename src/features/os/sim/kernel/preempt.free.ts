// The preemptive kernel: the frames of a job given back (`kfinish`, `kfreeown`) and the frame allocator (`kalloc`).

import { KSLOT, KSLOT_BYTES, TIMER_BASE, TIMER_REG } from '@/core/sim/memmap';
import { FMAP, FMAP_LAST, HINT, KERNEL_NAP, PCB, PCBS, SLEEP } from './layout';
import { jobEndAsm, kthrdeadAsm } from './preempt.end';
import { jtEnd } from './shared';
import type { PreemptCtx } from './types';

/** `kfreeown`: the code from `kfo1` on. The list is the job's own and nobody takes from it, so only the hint needs the lock. */
const kfo1Asm = (ctx: PreemptCtx): string[] => {
  const { FL, FREE, lockIn, unlockIn } = ctx;
  return [
    '  slli t1, t1, 2',
    `  lw t2, ${FL}(t1)`, // the job's newest frame
    `  sw zero, ${FL}(t1)`,
    `  li t1, ${FMAP}`,
    `  li t4, ${FMAP_LAST}`, // the lowest freed entry
    '  li s2, 0', // how many
    '  beq t2, zero, kfo3',
    'kfo1:',
    '  slli t2, t2, 2',
    '  add t2, t2, t1',
    '  lw t3, 0(t2)',
    '  sw zero, 0(t2)',
    '  addi s2, s2, 1',
    '  bge t2, t4, kfo2',
    '  mv t4, t2',
    'kfo2:',
    '  srli t2, t3, 12', // the one it took before
    '  bne t2, zero, kfo1',
    'kfo3:',
    ...lockIn('kfl0', ['t1', 't2', 't3']),
    `  lw t2, ${HINT}(zero)`, // nothing below the hint is free
    '  bge t4, t2, kfo4',
    `  sw t4, ${HINT}(zero)`,
    'kfo4:',
    `  lw t2, ${FREE}(zero)`,
    '  add t2, t2, s2',
    `  sw t2, ${FREE}(zero)`,
    ...unlockIn('t2'),
    '  ret',
  ];
};

/** `kalloc`: the free entry at t0 becomes the frame of the owner word in a0, first in its job's list; a0 = the frame (clobbers t0-t2). */
const claimAsm = (ctx: PreemptCtx): string[] => {
  const { FL, FREE } = ctx;
  return [
    `  lw t2, ${FREE}(zero)`,
    '  addi t2, t2, -1',
    `  sw t2, ${FREE}(zero)`,
    '  addi t2, t0, 4',
    `  sw t2, ${HINT}(zero)`,
    '  andi t1, a0, 255',
    '  slli t1, t1, 2',
    `  lw t2, ${FL}(t1)`,
    '  slli t2, t2, 12',
    '  or t2, t2, a0',
    '  sw t2, 0(t0)',
    `  li t2, ${FMAP}`,
    '  sub t0, t0, t2',
    '  srli a0, t0, 2',
    `  sw a0, ${FL}(t1)`,
  ];
};

/** `preemptive`: the code from `kfl1` on. */
export const kfl1Asm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, KD } = ctx;
  return [
    '  bne t1, t2, kfz3',
    ...(thr
      ? [
          `  li t1, ${PCBS}`,
          `  li t2, ${PCBS + 8 * PCB.BYTES}`,
          'kfl1:',
          `  lw t3, ${PCB.SLOT}(t1)`,
          '  bne t3, a0, kfn',
          `  lw t4, ${PCB.CORE}(t1)`,
          '  bne t4, zero, kfn',
          `  sw zero, ${PCB.SLOT}(t1)`,
          `  lw t4, ${KSLOT.LIVE}(a0)`,
          '  addi t4, t4, -1',
          `  sw t4, ${KSLOT.LIVE}(a0)`,
          'kfn:',
          `  addi t1, t1, ${PCB.BYTES}`,
          '  bne t1, t2, kfl1',
          'kfd:',
          '  call kuk',
        ]
      : []),
    ...(smp ? [] : ['  li t0, 4', `  sw t0, ${KSLOT.STATE}(a0)`]),
    // falls into kfinish

    // ---- kfinish: a0 = the slot of the job that ended: give back its frames, stop the timer when nothing else runs, switch ----
    'kfinish:',
    `  sw zero, ${SLEEP}(zero)`,
    ...(thr ? kthrdeadAsm(ctx) : jobEndAsm(ctx)),

    // kfreeown: free every frame of the job with owner id t1, by its list (clobbers t1-t4 and s2)
    'kfreeown:',
    ...kfo1Asm(ctx),

    // kcnt: a0 = jobs running (clobbers t0-t3)
    'kcnt:',
    `  li t0, ${KD}`,
  ];
};

/** `preemptive`: the code from `kc1` on. */
export const kc1Asm = (ctx: PreemptCtx): string[] => {
  const { lockIn, unlockIn } = ctx;
  return [
    ...jtEnd('t1', 't0'),
    '  li a0, 0',
    'kc1:',
    `  lw t2, ${KSLOT.STATE}(t0)`,
    '  li t3, 3',
    '  bne t2, t3, kc2',
    '  addi a0, a0, 1',
    'kc2:',
    `  addi t0, t0, ${KSLOT_BYTES}`,
    '  bne t0, t1, kc1',
    '  ret',

    // kalloc: a0 = the owner word to write -> a0 = a free frame (now owned), or 0 (clobbers t0-t2)
    'kalloc:',
    ...lockIn('kal0', ['t0', 't1', 't2']),
    `  lw t0, ${HINT}(zero)`,
    `  li t1, ${FMAP_LAST}`,
    'ka1:',
    '  lw t2, 0(t0)',
    '  beq t2, zero, ka2',
    '  addi t0, t0, 4',
    '  bne t0, t1, ka1',
    '  li a0, 0',
    ...unlockIn('t0'),
    '  ret',
    'ka2:',
    ...claimAsm(ctx),
    ...unlockIn('t0'),
    '  ret',
  ];
};

/** `preemptive`: the code from `kalloc_nl` on. */
export const kallocNlAsm = (ctx: PreemptCtx): string[] => {
  const { thr, K } = ctx;
  return [
    ...(thr
      ? [
          // kalloc_nl: the same with the big kernel lock already held (the page-fault handler holds it while it changes the page tables of a job its other threads share)
          'kalloc_nl:',
          `  lw t0, ${HINT}(zero)`,
          `  li t1, ${FMAP_LAST}`,
          'kan1:',
          '  lw t2, 0(t0)',
          '  beq t2, zero, kan2',
          '  addi t0, t0, 4',
          '  bne t0, t1, kan1',
          '  li a0, 0',
          '  ret',
          'kan2:',
          ...claimAsm(ctx),
          '  ret',
        ]
      : []),

    // kidle: the kernel has nothing to do (t3 = the jobs running, counted by krun): while programs run, give the processor to them at once instead of spinning
    'kidle:',
    '  beq t3, zero, kloop',
    `  li t0, ${KERNEL_NAP}`,
    `  sw t0, ${SLEEP}(zero)`,
    `  li t2, ${TIMER_BASE}`,
    '  li t0, 1',
    `  sw t0, ${TIMER_REG.KICK}(t2)`,
    '  j kloop',

    // ---- kstart: a0 = the slot to run. Tables and image frames come from the frame map, the program is read in, its context is made ----
    'kstart:',
    `  sw ra, ${K}(zero)`,
    `  sw a0, ${K + 4}(zero)`,
  ];
};
