// The paged kernels (OS 2): the frame allocators, the tables of a job and the page-fault handler.

import { KSLOT, MMU_BASE, MMU_REG, PAGED_TABLES, PAGED_TABLES_BYTES, USER_BASE } from '@/core/sim/memmap';
import { blockFault } from './blocks';
import { cardFault2 } from './cards';
import { ARENA1_END, BUMP1, CLUSTER_MAX, FRAME_END, KBUMP } from './layout';
import { clearLines, clearPage, clearRow } from './shared';

/** A frame allocator inline (the page-fault handler has no stack to call from): the next free frame into t2 and how many follow it (itself included) into t3; the program ends (kpkill) when there is none. */
export interface Frames {
  /** The word that holds the next free frame. */
  bumpAt: number;
  next: (tag: string) => string[];
  /** About how many frames are free from t2 on, into t3. */
  left: readonly string[];
}

/**
 * OS 2's frame allocator. The pointer skips from the tables' frames (0xb0) to 0x100, the first frame above the OS. On the multicore image it also skips core 1's
 * arena (frames 0x100 up to `ARENA_END`, a word that is 0 when there is no second core).
 */
export const frames2: Frames = {
  bumpAt: KBUMP,
  next: () => [
    `  lw t2, ${KBUMP}(zero)`,
    `  li t3, ${PAGED_TABLES >> 8}`,
    '  sub t3, t3, t2',
    '  bge zero, t3, kpkill',
  ],
  left: [],
};

/** Core 1's frame allocator: the frames of its arena. */
export const frames1: Frames = {
  bumpAt: BUMP1,
  next: () => [`  lw t2, ${BUMP1}(zero)`, `  li t3, ${ARENA1_END}`, '  sub t3, t3, t2', '  bge zero, t3, kpkill'],
  left: [],
};

/** Where `mapTables` builds a job's tables, and its label tag. */
interface MapSpec {
  tag: string;
  tbl: number;
  shift: number;
  cur: number;
  bumpAt: number;
  bumpFrom: number;
  /** The word pair that remembers the last fault (`pageFault`). */
  run: number;
}

/** The entries of the tables at `tbl` that are the same for every job, built once at boot: level 1 with its three level 2 tables, the ROM and the OS up to `kendPage`. */
export function fixedTables(tag: string, tbl: number, kendPage: number): string[] {
  return [
    `  li t0, ${tbl}`,
    `  li t1, ${tbl + PAGED_TABLES_BYTES}`,
    ...clearLines(`kmz${tag}`, 't0', 't1'),
    `  li t0, ${tbl}`,
    `  li t1, ${tbl + 0x1_00 + 1}`,
    '  sw t1, 0(t0)', // level 1 entry 0: virtual 0x0000..0x3fff
    `  li t1, ${tbl + 0x3_00 + 1}`,
    '  sw t1, 12(t0)', // entry 3: 0xc000..0xffff, the OS and the stack
    `  li t0, ${tbl + 0x1_00}`,
    '  li t1, 5',
    `  li t2, ${USER_BASE + 5}`,
    `kmr${tag}:`, // the ROM: identity, read and run
    '  sw t1, 0(t0)',
    '  addi t0, t0, 4',
    '  addi t1, t1, 256',
    `  bne t1, t2, kmr${tag}`,
    `  li t0, ${tbl + 0x3_00}`,
    `  li t1, ${0xc0_00 + 5}`,
    `  li t2, ${kendPage + 5}`,
    `kmk${tag}:`, // the OS: identity, read and run
    '  sw t1, 0(t0)',
    '  addi t0, t0, 4',
    '  addi t1, t1, 256',
    `  bne t1, t2, kmk${tag}`,
  ];
}

/**
 * The tables of a job just loaded, at `tbl`: what the last job had (its big heap, its image, its heap and its stack) is cleared, the entries of `fixedTables` stay, the
 * image is mapped at virtual + `shift`, and the frame pointer at `bumpAt` goes to `bumpFrom`. `cur` holds the job's slot. Labels get `tag`.
 */
export function mapTables(ctx: MapSpec): string[] {
  const { tag, tbl, shift, cur, bumpAt, bumpFrom, run } = ctx;
  return [
    `  lw t2, ${run}(zero)`,
    `  li t0, ${tbl}`,
    `  li t1, ${tbl + 0x1_00}`,
    '  lw t4, 4(t0)',
    '  sw zero, 4(t0)', // entry 1: 0x4000..0x7fff, the heap: the first touch gives it a block or its table (`blockFault`)
    `  beq t2, zero, kmn${tag}`, // the last job had no page fault: only its image is there
    ...clearRow('t0', 16, 3),
    '  addi t0, t0, 64',
    ...clearLines(`kma${tag}`, 't0', 't1'), // level 1 from entry 4 on: the big heap
    '  addi t0, t1, 256',
    '  addi t2, t0, 1',
    `  bne t4, t2, kmh${tag}`, // it had no small heap pages
    '  addi t2, t0, 256',
    ...clearLines(`kmb${tag}`, 't0', 't2'), // the heap
    `kmh${tag}:`,
    ...clearRow('t1', 0x2_c0, 4), // the stack
    `kmn${tag}:`,
    ...clearRow('t1', 0x40, 12), // the image
    `  li t4, ${cur}`,
    '  lw t4, 0(t4)',
    `  lw t4, ${KSLOT.LEN}(t4)`,
    '  slli t4, t4, 2',
    '  addi t4, t4, 255',
    '  srli t4, t4, 8', // the program's pages
    `  li t0, ${tbl + 0x1_00 + 4 * (USER_BASE >> 8)}`,
    `  li t1, ${USER_BASE + shift + 7}`,
    `kmi${tag}:`, // its image: read, write, run
    '  sw t1, 0(t0)',
    '  addi t0, t0, 4',
    '  addi t1, t1, 256',
    '  addi t4, t4, -1',
    `  bne t4, zero, kmi${tag}`,
    `  sw zero, ${run}(zero)`, // no fault yet
    `  li t1, ${bumpFrom}`,
    `  sw t1, ${bumpAt}(zero)`, // the first frame for the program's own memory
  ];
}

/** A core's page-fault handler: its label tag, its tables, its scratch words, the words of its last fault and its frame allocator. */
interface PageFaultSpec {
  tag: string;
  tbl: number;
  pfs: number;
  run: number;
  /** The word with the slot of the core's job. */
  cur: number;
  frames: Frames;
  /** The multicore image, and the core this handler is for. */
  smp: boolean;
  core: 0 | 1;
}

/** `pageFault`: the code from `kpf<tag>` on. */
const pageFaultEntryAsm = (ctx: PageFaultSpec): string[] => {
  const { tag, tbl, pfs, frames, run, cur, smp, core } = ctx;
  return [
    `kpf${tag}:`,
    `  sw t0, ${pfs}(zero)`,
    `  sw t1, ${pfs + 4}(zero)`,
    `  sw t2, ${pfs + 8}(zero)`,
    `  sw t3, ${pfs + 12}(zero)`,
    `  sw t4, ${pfs + 16}(zero)`,
    `  li t0, ${MMU_BASE}`,
    `  lw t1, ${MMU_REG.FAULT_CAUSE}(t0)`,
    '  li t2, 1',
    `  beq t1, t2, kpg${tag}`,
    ...cardFault2({ tag, tbl, cur, smp, core, out: `kpx${tag}` }), // only a missing page or a card can be fixed
    `kpg${tag}:`,
    `  lw t1, ${MMU_REG.FAULT_ADDR}(t0)`,
    '  srli t1, t1, 8', // the page number
    '  li t2, 64',
    '  blt t1, t2, kpkill',
    '  li t2, 128',
    `  blt t1, t2, kpb${tag}`, // 0x40..0x7f: the heap
    '  li t2, 240',
    '  blt t1, t2, kpkill',
    '  li t2, 256',
    `  blt t1, t2, kpok${tag}`, // 0xf0..0xff: the stack
    `  li t2, ${FRAME_END}`,
    '  bge t1, t2, kpkill', // 0x100..0xfff: the big heap
    `kpb${tag}:`,
    ...blockFault({ tag, tbl, run, smp, core, out: `kpx${tag}` }),
    `kpok${tag}:`,
    `  li t0, ${tbl}`,
    '  srli t2, t1, 6',
    '  slli t2, t2, 2',
    '  add t0, t0, t2', // this page's entry in the level 1 table
    '  lw t2, 0(t0)',
    `  bne t2, zero, kphave${tag}`,
    ...frames.next(`a${tag}`), // a frame for the level 2 table
    '  addi t3, t2, 1',
    `  sw t3, ${frames.bumpAt}(zero)`,
    '  slli t3, t2, 8',
    ...clearPage('t3'),
    '  addi t2, t3, 1',
    '  sw t2, 0(t0)',
    `kphave${tag}:`,
    '  addi t0, t2, -1', // the level 2 table (its entry is its address with the valid bit)
    '  andi t2, t1, 63',
    '  slli t2, t2, 2',
    '  add t0, t0, t2', // the page's entry in it
  ];
};

/**
 * `pageFault`: how many pages this fault maps, into t4, and the first frame into t2. A program that goes through its memory in order faults on the page after the last ones it got: then the fault
 * maps twice as many as the last (up to `CLUSTER_MAX`), so a big buffer costs a few faults. Any other fault maps one page. A cluster ends at the end of its
 * level 2 table, at a page that is mapped already, and at a quarter of the free frames, so memory never runs out for pages that nobody asked for.
 */
const pageFaultClusterAsm = (ctx: PageFaultSpec): string[] => {
  const { tag, run, frames } = ctx;
  return [
    '  li t4, 1',
    `  lw t3, ${run}(zero)`, // the page after the last fault's pages
    `  bne t1, t3, kpn${tag}`,
    `  lw t4, ${run + 4}(zero)`,
    `  li t3, ${CLUSTER_MAX}`,
    `  bge t4, t3, kpn${tag}`,
    '  slli t4, t4, 1',
    `kpn${tag}:`,
    `  sw t4, ${run + 4}(zero)`,
    '  li t3, 64',
    '  andi t2, t1, 63',
    '  sub t3, t3, t2', // the pages left in this table
    `  bge t3, t4, kpm${tag}`,
    '  mv t4, t3',
    `kpm${tag}:`,
    ...frames.next(`b${tag}`),
    `  bge t3, t4, kpq${tag}`, // the frames that follow one another
    '  mv t4, t3',
    `kpq${tag}:`,
    ...frames.left,
    '  srli t3, t3, 2',
    `  bge t3, t4, kpo${tag}`,
    '  mv t4, t3',
    `  bne t4, zero, kpo${tag}`,
    '  li t4, 1',
    `kpo${tag}:`,
    '  add t1, t1, t4',
    `  sw t1, ${run}(zero)`,
  ];
};

/** `pageFault`: the pages, each in its table and cleared. */
const pageFaultMapAsm = (ctx: PageFaultSpec): string[] => {
  const { tag, pfs, frames } = ctx;
  return [
    '  slli t2, t2, 8',
    '  slli t4, t4, 8',
    '  add t4, t4, t2',
    `kpl${tag}:`,
    '  lw t1, 0(t0)',
    `  bne t1, zero, kpe${tag}`, // mapped already
    '  addi t1, t2, 3', // the frame, valid and writable
    '  sw t1, 0(t0)',
    '  addi t0, t0, 4',
    ...clearPage('t2'),
    '  addi t2, t2, 256',
    `  bne t2, t4, kpl${tag}`,
    `kpe${tag}:`,
    '  srli t2, t2, 8',
    `  sw t2, ${frames.bumpAt}(zero)`,
    `kpx${tag}:`,
    `  lw t0, ${pfs}(zero)`,
    `  lw t1, ${pfs + 4}(zero)`,
    `  lw t2, ${pfs + 8}(zero)`,
    `  lw t3, ${pfs + 12}(zero)`,
    `  lw t4, ${pfs + 16}(zero)`,
    '  iret',
  ];
};

/** The page-fault handler of a core: tables at `tbl`, scratch words at `pfs`, the last fault at `run`. The handler for core 0 is `kpf`, for core 1 `kpf1`. */
export function pageFault(ctx: PageFaultSpec): string[] {
  return [...pageFaultEntryAsm(ctx), ...pageFaultClusterAsm(ctx), ...pageFaultMapAsm(ctx)];
}
