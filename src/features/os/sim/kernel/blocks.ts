// The paged kernel's pool of big blocks (OS 2): the RAM above 64K in blocks of 16K, which one level 1 entry maps as one large page. The cores share the pool.
// A program gets a block when it first touches a 16K part of its big heap. The end of the job gives its blocks back; the idle kernel clears them for the next program.

import { MMU_BASE, MMU_REG, PteBit } from '@/core/sim/memmap';
import { ARENA1_END, BLOCK_TABLE, FRAMES_PER_BLOCK, LOCK, NFRAMES, POOL, SMPON } from './layout';
import { clearLines } from './shared';

/** A block's word in the table: free and clean, free with an old program's data in it, or `Held` + the core whose job has it. */
const BlockState = { Clean: 0, Dirty: 1, Held: 2 } as const;

/** Where the level 2 table of the heap (virtual 0x4000 to 0x7fff, level 1 entry 1) is in a job's tables. */
const HEAP_TABLE = 0x2_00;

const BLOCK_SIZE = 256 * FRAMES_PER_BLOCK;
/** Bytes the idle kernel clears on one pass of its loop: a new job never waits long for it. */
const CLEAN_STEP = 1024;

const lock = (label: string, a: string, b: string): string[] => [
  `${label}:`,
  `  li ${a}, ${LOCK}`,
  `  li ${b}, 1`,
  `  amoswap ${b}, ${b}, (${a})`,
  `  bne ${b}, zero, ${label}`,
];
const unlock = (smp: boolean): string[] => (smp ? [`  sw zero, ${LOCK}(zero)`] : []);

/** At boot: the blocks the machine has (`NFRAMES` is set), all of them to be cleared. With a second core its arena is not in the pool. */
export function poolInit(smp: boolean): string[] {
  return [
    '  li t1, 256', // the first frame above the OS
    ...(smp ? [`  lw t2, ${SMPON}(zero)`, '  beq t2, zero, kbi0', `  li t1, ${ARENA1_END}`, 'kbi0:'] : []),
    '  srli t1, t1, 4',
    `  li t2, ${BLOCK_TABLE}`,
    '  add t1, t1, t2',
    `  sw t1, ${POOL.FIRST}(zero)`,
    `  sw t1, ${POOL.CLEAN}(zero)`,
    `  lw t0, ${NFRAMES}(zero)`,
    '  srli t0, t0, 6',
    '  slli t0, t0, 2',
    '  add t0, t0, t2',
    `  li t2, ${BlockState.Dirty}`,
    'kbi1:',
    `  sw t1, ${POOL.END}(zero)`,
    '  bge t1, t0, kbi2',
    '  sw t2, 0(t1)',
    '  addi t1, t1, 4',
    '  j kbi1',
    'kbi2:',
  ];
}

/** The part of the page-fault handler that serves the big heap. */
interface BlockFaultSpec {
  tag: string;
  tbl: number;
  run: number;
  smp: boolean;
  /** The core this handler is for. */
  core: 0 | 1;
}

/** With the pool empty: wait while the other core's job holds blocks, unless that job waits too. Else the program takes what small frames are left (`kpok`). */
const blockWait = ({ tag, smp, core }: BlockFaultSpec): string[] => {
  const mine = POOL.WAIT + 4 * core,
    other = 1 - core;
  return [
    `kbno${tag}:`,
    ...(smp
      ? [
          `  lw t2, ${POOL.HELD + 4 * other}(zero)`,
          `  lw t3, ${POOL.WAIT + 4 * other}(zero)`,
          ...unlock(smp),
          `  beq t2, zero, kbsm${tag}`,
          `  bne t3, zero, kbsm${tag}`,
          `  sw t2, ${mine}(zero)`,
          `  j kbg${tag}`,
        ]
      : []),
    `kbsm${tag}:`,
    ...(smp ? [`  sw zero, ${mine}(zero)`] : []),
    `  li t1, ${MMU_BASE}`,
    `  lw t1, ${MMU_REG.FAULT_ADDR}(t1)`,
    '  srli t1, t1, 8',
  ];
};

/** Block t3 is the one to take, t1 is 0 when it is clean: from the end of the table (t3) down to its start (t2), a clean block first. */
const blockScan = ({ tag, tbl }: BlockFaultSpec): string[] => [
  `kbs${tag}:`,
  `  beq t3, t2, kbd${tag}`,
  '  addi t3, t3, -4',
  '  lw t4, 0(t3)',
  `  beq t4, zero, kbc${tag}`,
  `  addi t4, t4, ${-BlockState.Dirty}`,
  `  bne t4, zero, kbs${tag}`,
  '  mv t1, t3',
  `  j kbs${tag}`,
  `kbc${tag}:`, // a clean block
  '  li t1, 0',
  `  j kbt${tag}`,
  `kbd${tag}:`,
  `  li t2, ${tbl + 4}`,
  `  beq t0, t2, kblow${tag}`,
  `  beq t1, zero, kbno${tag}`,
  '  mv t3, t1',
];

/** `pageFault`: page `t1` is in the heap or the big heap and the registers t0-t4 are saved. A 16K part of the space with no table gets a block (the heap a clean one only); ends at `out`, or falls into `kpok` with the page in `t1`. */
export function blockFault(ctx: BlockFaultSpec & { out: string }): string[] {
  const { tag, tbl, run, smp, core, out } = ctx;
  return [
    `  li t0, ${tbl}`,
    '  srli t2, t1, 6',
    '  slli t2, t2, 2',
    '  add t0, t0, t2', // this page's entry in the level 1 table
    '  lw t2, 0(t0)',
    `  bne t2, zero, kpok${tag}`,
    `kbg${tag}:`,
    ...(smp ? lock(`kbl${tag}`, 't2', 't3') : []),
    '  li t1, 0', // a dirty block
    `  lw t2, ${POOL.FIRST}(zero)`,
    `  lw t3, ${POOL.END}(zero)`,
    ...blockScan(ctx),
    `kbt${tag}:`, // take block t3 (t1: 0 when it is clean)
    `  li t4, ${BlockState.Held + core}`,
    '  sw t4, 0(t3)',
    `  sw t4, ${POOL.HELD + 4 * core}(zero)`,
    `  sw zero, ${POOL.WAIT + 4 * core}(zero)`,
    ...unlock(smp),
    `  li t2, ${BLOCK_TABLE}`,
    '  sub t3, t3, t2',
    '  slli t3, t3, 12', // its address
    `  addi t2, t3, ${PteBit.Valid | PteBit.Write | PteBit.Large}`,
    '  sw t2, 0(t0)',
    `  sw t2, ${run}(zero)`, // the tables are used: the next job clears them
    `  beq t1, zero, ${out}`,
    `  li t4, ${BLOCK_SIZE}`,
    '  add t4, t4, t3',
    ...clearLines(`kbz${tag}`, 't3', 't4'),
    `  j ${out}`,
    `kblow${tag}:`, // the heap: clearing 16K for it would cost more than a few small pages, so it gets its level 2 table
    ...unlock(smp),
    `  li t2, ${tbl + HEAP_TABLE + PteBit.Valid}`,
    '  sw t2, 0(t0)',
    `  j kbsm${tag}`,
    ...blockWait(ctx),
  ];
}

/** The end of a job: its blocks go back to the pool, to be cleared. Clobbers t0-t2 and t4. On two cores the caller has the lock. */
export function blockRelease(core: 0 | 1): string[] {
  const held = POOL.HELD + 4 * core;
  return [
    `  lw t4, ${held}(zero)`,
    `  beq t4, zero, kbrx${core}`,
    `  sw zero, ${held}(zero)`,
    `  lw t0, ${POOL.FIRST}(zero)`,
    `  lw t1, ${POOL.END}(zero)`,
    `kbr${core}:`,
    '  lw t2, 0(t0)',
    `  bne t2, t4, kbrn${core}`,
    `  li t2, ${BlockState.Dirty}`,
    '  sw t2, 0(t0)',
    `kbrn${core}:`,
    '  addi t0, t0, 4',
    `  bne t0, t1, kbr${core}`,
    `  lw t0, ${POOL.FIRST}(zero)`,
    `  sw t0, ${POOL.CLEAN}(zero)`, // the idle kernel looks at the blocks again
    `  sw zero, ${POOL.AT}(zero)`,
    `kbrx${core}:`,
  ];
}

/** With no job to run: clear a piece of a free dirty block, then back to `kloop`. The word `POOL.CLEAN` is the block it looks at, `POOL.AT` how far it is. */
export function blockClean(smp: boolean): string[] {
  return [
    'kbclean:',
    `  lw t3, ${POOL.CLEAN}(zero)`,
    `  lw t4, ${POOL.END}(zero)`,
    '  beq t3, t4, kloop', // every block is clean or in use
    ...(smp ? lock('kbcl', 't0', 't1') : []),
    '  lw t0, 0(t3)',
    `  addi t0, t0, ${-BlockState.Dirty}`,
    '  bne t0, zero, kbcn',
    `  li t2, ${BLOCK_TABLE}`,
    '  sub t2, t3, t2',
    '  slli t2, t2, 12',
    `  lw t4, ${POOL.AT}(zero)`,
    '  add t0, t2, t4',
    `  li t1, ${CLEAN_STEP}`,
    '  add t4, t4, t1',
    `  sw t4, ${POOL.AT}(zero)`,
    '  add t1, t1, t0',
    ...clearLines('kbcz', 't0', 't1'),
    `  li t0, ${BLOCK_SIZE}`,
    '  bne t4, t0, kbcx',
    `  sw zero, 0(t3)`, // clean
    'kbcn:',
    '  addi t3, t3, 4',
    `  sw t3, ${POOL.CLEAN}(zero)`,
    `  sw zero, ${POOL.AT}(zero)`,
    'kbcx:',
    ...unlock(smp),
    '  j kloop',
  ];
}
