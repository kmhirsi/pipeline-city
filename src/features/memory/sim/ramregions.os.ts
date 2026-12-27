// The RAM regions the OS owns while it is up (`ramregions.ts`): its header, its code and its tables. Derived from the memory map only.

import {
  KDATA_BASE,
  KDATA_SLOTS,
  KERNEL_BASE,
  KSLOT_BYTES,
  NICA,
  OS_HEADER_BASE,
  PAGED_TABLES,
  PAGED_TABLES_BYTES,
} from '../../cpu/sim/isa';
import {
  CORE_WORDS_END,
  DATA_END_MANY,
  FAULT_RUNS_END,
  FMAP,
  FRAME_END,
  JT_BASE,
  JT_SLOTS,
  kdataEndFor,
  kernelImageFor,
  placesFor,
  SETS_AT,
} from '../../os/sim/kernel';
import type * as regionTypes from './ramregions';

/** The boot header and the kernel's code. */
function codeRegions(name: string, tier: number, wide: boolean): regionTypes.RamRegion[] {
  return [
    {
      id: 'os-header',
      kind: 'os',
      name: 'OS header',
      note: 'The boot header: magic, queue and program slots, where the spool starts.',
      lo: OS_HEADER_BASE,
      hi: KERNEL_BASE,
    },
    {
      id: 'os-kernel',
      kind: 'os',
      name,
      note: "The kernel's code: it ingests keys, loads a job from the spool, runs it and flashes the result.",
      lo: KERNEL_BASE,
      hi: Math.min(KERNEL_BASE + kernelImageFor(tier, wide, wide).length * 4, NICA), // the part after it is the boot's: the driver's area takes its place
    },
  ];
}

/** The page tables of the paged OS (tier 2 and up). */
const PAGE_TABLES: regionTypes.RamRegion = {
  id: 'os-tables',
  kind: 'osdata',
  name: 'Page tables',
  note: 'The page tables of the running program: one level 1 table and the level 2 tables it points to.',
  lo: PAGED_TABLES,
  hi: PAGED_TABLES + PAGED_TABLES_BYTES,
};

/** The kernel's job slots; the preemptive OS (tier 3 and up) keeps the processes there. */
function slotRegion(tier: number, wide: boolean): regionTypes.RamRegion {
  const pre = tier >= 3;
  return {
    id: 'os-table',
    kind: 'osdata',
    name: pre ? 'Job table and processes' : 'Job table',
    note: pre
      ? `${KDATA_SLOTS} job slots of ${KSLOT_BYTES} bytes, each program's saved registers and the map of RAM frames.`
      : `${KDATA_SLOTS} job slots of ${KSLOT_BYTES} bytes: state, key, length, spool block and the result text.`,
    lo: KDATA_BASE,
    hi: wide ? DATA_END_MANY : kdataEndFor(tier),
  };
}

/** The extra tables of the preemptive OS. */
function preemptiveRegions(wide: boolean): regionTypes.RamRegion[] {
  const at = placesFor(true, wide);
  return [
    {
      id: 'os-jtable',
      kind: 'osdata',
      name: 'Job table',
      note: `${JT_SLOTS} job slots of ${KSLOT_BYTES} bytes (the queue uses as many as the spool map holds): state, key, length, spool block and the result text; then each job's last page fault.`,
      lo: JT_BASE,
      hi: FAULT_RUNS_END,
    },
    {
      id: 'os-fmap',
      kind: 'osdata',
      name: 'Frame map',
      note: "One word per 256-byte frame of RAM: free, or whose it is (a program's image, its memory or its page tables).",
      lo: FMAP,
      hi: FMAP + 4 * FRAME_END,
    },
    {
      id: 'os-tables',
      kind: 'osdata',
      name: 'Page tables',
      note: `${at.contexts} sets of page tables, one for each program that can run: a level 1 table and three level 2 tables.`,
      lo: SETS_AT,
      hi: at.setsEnd,
    },
  ];
}

/** Only a server's kernel has it: the scratch words of its many cores and its queues, in the page the paged OS has its tables in. */
const CORE_BLOCKS: regionTypes.RamRegion = {
  id: 'os-cores',
  kind: 'osdata',
  name: "The cores' own words, the queues",
  note: 'A few words for each logical core, where its interrupt handler saves the registers it borrows. After them the queue of the jobs that wait to start and the queue of the results to send.',
  lo: PAGED_TABLES,
  hi: CORE_WORDS_END,
};

/** Everything the OS called `name` of this tier holds in RAM, from low to high in the legend's order. `wide`: the kernel of a server. */
export function osRegions(name: string, tier: number, wide = false): regionTypes.RamRegion[] {
  return [
    ...codeRegions(name, tier, wide),
    ...(tier === 2 ? [PAGE_TABLES] : []),
    ...(wide ? [CORE_BLOCKS] : []),
    slotRegion(tier, wide),
    ...(tier >= 3 ? preemptiveRegions(wide) : []),
  ];
}
