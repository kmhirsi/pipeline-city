// The preemptive kernel: the page-fault handler (`kpf`) and the end of a killed program (`kpkill`).

import { KSLOT, MMU_BASE, MMU_REG, PteBit } from '@/core/sim/memmap';
import {
  CLUSTER_MAX_PRE,
  FAULT_RUNS,
  FMAP,
  FMAP_LAST,
  FRAME_END,
  HINT,
  KSTK,
  KWORK,
  MEM_WAIT,
  PCB,
  PCBS,
  PC_S3,
  PFSB,
  POOL3,
  REQUEUED,
  RUNNING,
  SET_HEAP,
} from './layout';
import { cardFault3 } from './cards';
import { takeBlock3 } from './preempt.blocks';
import { clearPage, roff } from './shared';
import { secondary3 } from './smp3';
import type { PreemptCtx } from './types';

/** The owner word of a job's page without the slot: owner id = slot + 1, kind 1 (the program's own memory). */
const PAGE_OWNER = 0x1_01;

/** The registers the handler borrows, in the order of its scratch words. */
const SAVED = ['ra', 'a0', 't0', 't1', 't2', 't3', 't4'];

/** `preemptive`: the code from `kpf` on: the page that is missing, into t1, or the end of the program. */
const kpfEntryAsm = (ctx: PreemptCtx): string[] => {
  const { smp } = ctx;
  return [
    // ---- kpf: a program touched a page that is not mapped: frames for its heap, its big heap or its stack (and a level 2 table when that part of its space has none), or the end of the program ----
    ...(smp
      ? [
          'kpf:', // t0 = this core's block (the stub saved t0 in it); s3 keeps pointing at it
          `  sw s3, ${PC_S3}(t0)`,
          '  mv s3, t0',
          ...SAVED.filter((r) => r !== 't0').map((r) => `  sw ${r}, ${4 * SAVED.indexOf(r)}(s3)`),
        ]
      : ['kpf:', ...SAVED.map((r, i) => `  sw ${r}, ${PFSB + 4 * i}(zero)`)]),
    `  li t0, ${MMU_BASE}`,
    `  lw t1, ${MMU_REG.FAULT_CAUSE}(t0)`,
    '  li t2, 1',
    '  bne t1, t2, kcard',
    `  lw t1, ${MMU_REG.FAULT_ADDR}(t0)`,
    '  srli t1, t1, 8',
    '  li t2, 64',
    '  blt t1, t2, kpkill',
    '  li t2, 128',
    '  blt t1, t2, kpok', // 0x40..0x7f: the heap
    '  li t2, 240',
    '  blt t1, t2, kpkill',
    '  li t2, 256',
    '  blt t1, t2, kpok', // 0xf0..0xff: the stack
    `  li t2, ${FRAME_END}`,
    '  bge t1, t2, kpkill', // 0x100..0xfff: the big heap (virtual 0x10000 up)
    'kpok:',
  ];
};

/** `preemptive`: the page's entry in its level 2 table, into t0; the table is made when that part of the space has none. */
const kpfTableAsm = (ctx: PreemptCtx): string[] => {
  const { KD, curpf, pf, lockIn } = ctx;
  return [
    ...lockIn('kpl0', ['t0', 't2', 't3']), // the whole of the handler: the frames are everybody's, and on OS 4 the threads of a job share its page tables
    `  sw t1, ${pf(32)}`,
    ...curpf('t0'),
    `  lw t3, ${PCB.SLOT}(t0)`,
    `  li t2, ${KD}`,
    '  sub t3, t3, t2',
    '  srli t3, t3, 6',
    `  sw t3, ${pf(28)}`, // the slot
    `  lw t4, ${PCB.TABLE}(t0)`,
    '  srli t2, t1, 6',
    '  slli t2, t2, 2',
    '  add t4, t4, t2', // this page's entry in the level 1 table
    '  lw t0, 0(t4)',
    '  bne t0, zero, kphave',
    ...takeBlock3(ctx),
    // a level 2 table: the heap's is in the job's set, one of the big heap takes a frame
    `  addi t0, t4, ${SET_HEAP - 4}`,
    '  addi t2, t1, -128',
    '  blt t2, zero, kpt1',
    '  addi a0, t3, 513', // owner id, kind 2
    '  call kalloc',
    '  beq a0, zero, kpwait',
    '  slli t0, a0, 8',
    'kpt1:',
    '  call kclp',
    '  addi t0, t0, 1',
    '  sw t0, 0(t4)',
    `  lw t1, ${pf(32)}`,
    'kphave:',
    ...(ctx.thr ? [`  andi t2, t0, ${PteBit.Large}`, '  bne t2, zero, kpret'] : []), // another thread got the block while this one waited for the lock
    '  addi t0, t0, -1', // the level 2 table (its entry is its address with the valid bit)
    '  andi t2, t1, 63',
    '  slli t2, t2, 2',
    '  add t0, t0, t2', // the page's entry in it
    `  sw t0, ${pf(40)}`,
    ...(ctx.thr ? ['  lw t2, 0(t0)', '  bne t2, zero, kpret'] : []), // another thread mapped this page while this one waited for the lock
  ];
};

/**
 * `preemptive`: how many pages this fault maps, by the rule of OS 2 (`pageFault` in paging.ts): twice as many as the last fault when the program goes on where that one ended,
 * else one, up to `CLUSTER_MAX_PRE`, a quarter of the free frames and the end of the table. t1 = the page, t0 = its entry; leaves the end entry in t4 and the owner word in t3.
 */
const kpClusterAsm = (ctx: PreemptCtx): string[] => {
  const { FREE, pf } = ctx;
  return [
    `  lw t2, ${FREE}(zero)`,
    '  bne t2, zero, kpc0',
    '  call ksplit',
    '  beq t0, zero, kpwait',
    `  lw t0, ${pf(40)}`,
    `  lw t1, ${pf(32)}`,
    'kpc0:',
    `  lw t3, ${pf(28)}`,
    '  slli t3, t3, 2',
    `  li t2, ${FAULT_RUNS}`,
    '  add t3, t3, t2',
    '  lw t4, 0(t3)', // the job's last fault: the page after its pages << 8, how many it asked for
    '  li a0, 1',
    '  srli t2, t4, 8',
    '  bne t2, t1, kpc1',
    '  andi t4, t4, 255',
    '  slli a0, t4, 1',
    `  li t2, ${CLUSTER_MAX_PRE}`,
    '  bge t2, a0, kpc1',
    '  mv a0, t2',
    'kpc1:',
    '  mv ra, a0',
    `  lw t2, ${FREE}(zero)`,
    '  srli t2, t2, 2',
    '  bge t2, a0, kpc2',
    '  mv a0, t2',
    '  bne a0, zero, kpc2',
    '  li a0, 1',
    'kpc2:',
    '  li t2, 64',
    '  andi t4, t1, 63',
    '  sub t2, t2, t4', // the pages left in this table
    '  bge t2, a0, kpc3',
    '  mv a0, t2',
    'kpc3:',
    '  slli t4, a0, 2',
    '  add t4, t4, t0',
    '  add t1, t1, a0',
    '  slli t1, t1, 8',
    '  or t1, t1, ra',
    '  sw t1, 0(t3)',
    `  lw t3, ${pf(28)}`,
    `  addi t3, t3, ${PAGE_OWNER}`,
  ];
};

/** `preemptive`: takes free frames in the order of the map, writes each into the job's list and its table, and clears it, in one walk under the lock. */
const kpFramesAsm = (ctx: PreemptCtx): string[] => {
  const { FL } = ctx;
  return [
    '  andi t1, t3, 255',
    '  slli t1, t1, 2',
    `  lw a0, ${FL}(t1)`, // the job's newest frame
    `  li t1, ${FMAP}`,
    `  lw t2, ${HINT}(zero)`,
    'kpl:',
    '  lw ra, 0(t2)',
    '  bne ra, zero, kpx', // not free
    '  lw ra, 0(t0)',
    '  bne ra, zero, kpe', // mapped already
    '  slli ra, a0, 12',
    '  or ra, ra, t3',
    '  sw ra, 0(t2)', // the job's, with the frame it took before
    '  sub ra, t2, t1',
    '  srli a0, ra, 2',
    '  slli ra, a0, 8',
    ...clearPage('ra'),
    '  addi ra, ra, 3', // the frame, valid and writable
    '  sw ra, 0(t0)',
    '  addi t0, t0, 4',
    '  addi t2, t2, 4',
    '  bne t0, t4, kpl',
    '  j kpe',
    'kpx:',
    '  addi t2, t2, 4',
    `  li ra, ${FMAP_LAST}`,
    '  bne t2, ra, kpl',
    'kpe:',
  ];
};

/** `preemptive`: the job's list, the hint and the count of free frames after the walk, and back to the program. */
const kpfReturnAsm = (ctx: PreemptCtx): string[] => {
  const { smp, FL, FREE, pf, unlockIn } = ctx;
  return [
    `  sw t2, ${HINT}(zero)`,
    '  andi t1, t3, 255',
    '  slli t1, t1, 2',
    `  sw a0, ${FL}(t1)`,
    `  lw t1, ${pf(40)}`,
    '  sub t1, t0, t1',
    '  srli t1, t1, 2', // the pages mapped
    `  lw t2, ${FREE}(zero)`,
    '  sub t2, t2, t1',
    `  sw t2, ${FREE}(zero)`,
    'kpret:',
    ...unlockIn('t0'),
    'kprx:', // the lock is free
    ...(smp
      ? [...SAVED.map((r, i) => `  lw ${r}, ${4 * i}(s3)`), `  lw s3, ${PC_S3}(s3)`]
      : SAVED.map((r, i) => `  lw ${r}, ${PFSB + 4 * i}(zero)`)),
    '  iret',
  ];
};

/** `preemptive`: the page-fault handler. */
export const kpf3Asm = (ctx: PreemptCtx): string[] => [
  ...kpfEntryAsm(ctx),
  ...kpfTableAsm(ctx),
  ...kpClusterAsm(ctx),
  ...kpFramesAsm(ctx),
  ...kpfReturnAsm(ctx),
];

/** Every program waits for memory: the job of the context ra gives its memory back and goes to the queue again, or ends when it has the machine to itself. */
const requeueAsm = ({ thr, unlockIn }: PreemptCtx): string[] => [
  'kpw3:',
  `  lw a0, ${PCB.SLOT}(ra)`,
  ...(thr ? [`  lw t0, ${KSLOT.DEAD}(a0)`, '  bne t0, zero, kfd'] : []), // (another thread has ended the job)
  `  lw t0, ${RUNNING}(zero)`,
  '  addi t0, t0, -1',
  '  beq t0, zero, kpw4',
  `  li t0, ${REQUEUED}`,
  `  sw t0, ${KSLOT.DEAD}(a0)`,
  `  li sp, ${KSTK}`,
  ...(thr ? ['  j kflk'] : [...unlockIn('t0'), '  j kfinish']),
  'kpw4:',
  ...unlockIn('t0'),
  '  j kfault',
];

/** `preemptive`: the code from `kpkill` on. */
export const kpkillAsm = (ctx: PreemptCtx): string[] => {
  const { smp, at, curpf, pf, unlockIn } = ctx;
  return [
    'kclp:', // clears the page at t0
    ...clearPage('t0'),
    '  ret',
    ...cardFault3(ctx),
    'kpkill:',
    '  j kfault',
    // no memory left, or its card is another job's (t4 = 0; the lock is held): the program waits until a job ends or a block is clean; the faulting instruction runs again then
    'kpwait:',
    ...curpf('ra'),
    `  lw t0, ${POOL3.AT}(zero)`,
    '  bne t0, zero, kpw2', // the kernel is clearing a block
    `  li t0, ${PCBS}`,
    `  li t1, ${at.kernelPcb}`,
    'kpw1:',
    '  beq t0, t1, kpw3',
    '  mv t2, t0',
    `  addi t0, t0, ${PCB.BYTES}`,
    '  beq t2, ra, kpw1',
    `  lw t3, ${PCB.SLOT}(t2)`,
    '  beq t3, zero, kpw1',
    `  lw t3, ${PCB.WAIT}(t2)`,
    '  bne t3, zero, kpw1',
    'kpw2:',
    `  li t0, ${MEM_WAIT}`,
    `  sw t0, ${PCB.WAIT}(ra)`,
    ...(smp ? [] : [`  sw t0, ${PCB.CORE}(ra)`]), // (several cores: `kpick` does it when the registers are saved)
    '  beq t4, zero, kpw5', // for a card: the kernel has nothing to do about it
    `  sw t0, ${POOL3.WAITS}(zero)`,
    `  sw t0, ${KWORK}(zero)`, // the kernel's turn: it may have a block to clear
    'kpw5:',
    ...unlockIn('t0'),
    // as `ktimer1` wants them: t0 = the PCB, t0 to t2 saved in it, no line in t1, the other registers as the program had them
    '  mv t0, ra',
    ...['t0', 't1', 't2'].flatMap((r) => [`  lw t1, ${pf(4 * SAVED.indexOf(r))}`, `  sw t1, ${roff(r)}(t0)`]),
    ...['ra', 'a0', 't3', 't4'].map((r) => `  lw ${r}, ${pf(4 * SAVED.indexOf(r))}`),
    ...(smp ? [`  lw s3, ${PC_S3}(s3)`] : []),
    '  li t1, 0',
    '  j ktimer1',
    ...requeueAsm(ctx),
    ...(smp ? secondary3(at) : []),
  ];
};
