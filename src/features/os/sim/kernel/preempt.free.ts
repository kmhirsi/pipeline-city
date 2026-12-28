// The preemptive kernel: the frames of a job given back (`kfinish`, `kfreeown`) and the frame allocator (`kalloc`).

import { INTC_BASE, INTC_REG, KSLOT, PCH_REG, PchPhase } from '@/core/sim/memmap';
import { FMAP, FMAP_LAST, HINT, MEM_WAIT, PCB, PCBS, POOL3, ofSet } from './layout';
import { cardRelease3, kmwakeManyAsm } from './cards';
import { contextFreed } from './many';
import { clearAhead3, freeBlocks3, splitBlock3 } from './preempt.blocks';
import { jobEndAsm, kthrdeadAsm } from './preempt.end';
import { wakeIdle } from './preempt.pick';
import type { PreemptCtx } from './types';

/** `kfreeown`: the code from `kfo1` on. Then the contexts that wait for memory may try again. */
const kfo1Asm = (ctx: PreemptCtx): string[] => {
  const { at, FL, FREE, lock, lockIn, unlock, unlockIn } = ctx;
  const many = at.many !== null; // (a server's image is long: calls are shorter, and a2 and a3 are free here)
  return [
    '  slli t1, t1, 2',
    ...(many ? ['  mv a2, ra', '  mv a3, t1', ...lock, '  mv t1, a3'] : lockIn('kfl0', ['t2', 't3', 't4'])),
    '  srli t2, a1, 8',
    `  sw zero, ${ofSet(at.setOwners)}(t2)`, // its page tables are free
    ...cardRelease3(ctx),
    ...freeBlocks3(),
    ...(many ? unlock : []), // on a server the walk goes without the lock: a frame is anybody's from the moment its word is 0, and the count and the hint come after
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
    ...(many ? lock : []),
    `  lw t2, ${HINT}(zero)`, // nothing below the hint is free
    '  bge t4, t2, kfo4',
    `  sw t4, ${HINT}(zero)`,
    'kfo4:',
    `  lw t2, ${FREE}(zero)`,
    '  add t2, t2, s2',
    `  sw t2, ${FREE}(zero)`,
    ...(many
      ? ['  call kmwake', '  mv ra, a2', '  j kuk']
      : ['  mv s2, ra', '  call kmwake', '  mv ra, s2', ...unlockIn('t2'), '  ret']),
  ];
};

/** `kmwake`, with the lock: the contexts that wait for memory may try again (clobbers t2-t4). */
const kmwakeAsm = ({ smp, thr, at }: PreemptCtx): string[] => [
  'kmwake:',
  `  lw t2, ${POOL3.WAITS}(zero)`,
  '  beq t2, zero, kfo6',
  `  li t2, ${PCBS}`,
  `  li t3, ${at.kernelPcb}`,
  'kfo5:',
  `  sw zero, ${PCB.WAIT}(t2)`,
  `  lw t4, ${PCB.CORE}(t2)`,
  `  addi t4, t4, ${-MEM_WAIT}`,
  '  bne t4, zero, 8',
  `  sw zero, ${PCB.CORE}(t2)`,
  `  addi t2, t2, ${PCB.BYTES}`,
  '  bne t2, t3, kfo5',
  `  lw t4, ${POOL3.WAITS}(zero)`,
  `  sw zero, ${POOL3.WAITS}(zero)`,
  ...(thr ? ['kwt4:'] : []), // a job of t4 threads starts (`kstRunAsm`)
  ...(smp ? wakeIdle('t4', 'kfo6') : ['kfo6:']),
  '  ret',
];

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
  const { thr, at } = ctx;
  return [
    '  bne t1, t2, kfz3',
    ...(thr
      ? [
          'kflk:', // with the lock
          `  li t1, ${PCBS}`,
          `  li t2, ${at.kernelPcb}`,
          'kfl1:',
          `  lw t3, ${PCB.SLOT}(t1)`,
          '  bne t3, a0, kfn',
          ...(at.many === null ? [] : [`  sw zero, ${PCB.WAIT}(t1)`]), // (one on its way to wait finds out when it runs again)
          `  lw t4, ${PCB.CORE}(t1)`,
          `  andi t4, t4, ${MEM_WAIT - 1}`, // (one that waits for memory is on no core)
          '  bne t4, zero, kfn',
          `  sw zero, ${PCB.CORE}(t1)`,
          `  sw zero, ${PCB.SLOT}(t1)`,
          ...contextFreed(at.many, 't0', 't3'),
          `  lw t4, ${KSLOT.LIVE}(a0)`,
          '  addi t4, t4, -1',
          `  sw t4, ${KSLOT.LIVE}(a0)`,
          'kfn:',
          `  addi t1, t1, ${PCB.BYTES}`,
          '  bne t1, t2, kfl1',
          'kfd:',
          ...(at.many === null ? [`  sw sp, ${POOL3.WAITS}(zero)`, '  call kmwake'] : []), // a thread on its way to wait for memory or a card finds out too
          '  call kuk',
        ]
      : []),
    // falls into kfinish

    // ---- kfinish: a0 = the slot of the job that ended: give back its frames, stop the timer when nothing else runs, switch ----
    'kfinish:',
    ...(thr ? kthrdeadAsm(ctx) : jobEndAsm(ctx)),

    // kfreeown: give back the page tables a1 and every frame of the job with owner id t1, by its list (clobbers t1-t4 and s2, on a server a2 and a3 too)
    'kfreeown:',
    ...kfo1Asm(ctx),
    ...(ctx.at.many === null ? kmwakeAsm(ctx) : kmwakeManyAsm(ctx)),
  ];
};

/** `preemptive`: the code from `kalloc` on. */
export const kallocAsm = (ctx: PreemptCtx): string[] => {
  const { FREE } = ctx;
  return [
    // kalloc, with the big kernel lock: a0 = the owner word to write -> a0 = a free frame (now owned), or 0 (clobbers t0-t2)
    'kalloc:',
    `  lw t2, ${FREE}(zero)`,
    '  bne t2, zero, ka0',
    `  sw ra, ${POOL3.RA}(zero)`,
    '  call ksplit',
    `  lw ra, ${POOL3.RA}(zero)`,
    '  bne t0, zero, ka0',
    '  li a0, 0',
    '  ret',
    'ka0:',
    `  lw t0, ${HINT}(zero)`,
    '  j ka2',
    'ka1:',
    '  addi t0, t0, 4',
    'ka2:',
    '  lw t2, 0(t0)',
    '  bne t2, zero, ka1',
    ...claimAsm(ctx),
    '  ret',
    ...splitBlock3(ctx),
  ];
};

/** `preemptive`: the code from `kidle` on. */
export const kidleAsm = (ctx: PreemptCtx): string[] => [
  // kidle: the kernel has nothing to do (t3 = the jobs running, counted by krun): while programs run, the processor is theirs until there is work for the kernel (`KWORK`)
  'kidle:',
  '  beq t3, zero, 12',
  `  li t0, ${PchPhase.OsRun}`, // the phase is the programs' again
  `  sw t0, ${PCH_REG.PHASE}(s0)`,
  ...clearAhead3(ctx),
  'kyield:', // it goes on at the top of its loop, when `KWORK` is set
  `  li t2, ${INTC_BASE}`,
  `  sw zero, ${INTC_REG.CTRL}(t2)`,
  '  j kpick',
];
