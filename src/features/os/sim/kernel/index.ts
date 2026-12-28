// The OS v1 kernel, "single-task resident": a small program in the toy ISA (assembled at import) that the PCH ROM
// loads from the boot disk. It owns a job table in RAM (KDATA_BASE) and loops forever:
//
//   key in the port and enumerated?  known key with a result  -> flash the result onto the key (the client collects it
//                                                                when the key is pulled), free the slot after the flash
//                                    known key, no result yet  -> nothing (the player may pull it, it comes back later)
//                                    unknown key               -> INGEST: copy its program to the spool on disk
//   otherwise run the oldest queued job (one program at a time, `programSlots` is read from the header), by reading
//   its blocks from the spool into RAM at USER_BASE and jumping to it. The job ends with the usual jump to the ROM done
//   vector, whose epilogue hands control to `kdone` here (OS_MODE), which saves the job's output line as the result.
//
// Everything is real loads and stores on the CPU engine and the block device, so ingest, load and boot times depend on
// the CPU and the storage tier. See docs/OS.md for the table layout and the rules.

import { assemble } from '../../../cpu/sim/asm';
import {
  BLOCK_BYTES,
  KDATA_BASE,
  KERNEL_BASE,
  KERNEL_PAGEFAULT1,
  KERNEL_PVEC,
  KERNEL_SECONDARY,
  KERNEL_TVEC,
  NICA,
  OS_HEADER,
  OS_HEADER_BASE,
  OS_MAGIC,
  OS_SPOOL_MAP,
} from '@/core/sim/memmap';
import { JT_SLOTS, KDATA_LIMIT, KSTK, MAX_LCORES, kdataEndFor } from './layout';
import { DATA_END_MANY, MANY, STUB_BYTES } from './places';
import { kernelSource } from './source';

export {
  ARENA1,
  BLOCK_TABLE,
  FAULT_RUNS_END,
  FMAP,
  FREE_BLOCK_FRAME,
  FRAMES_PER_BLOCK,
  FRAME_END,
  FRAME_FIRST,
  FRAME_OWNER,
  JT_BASE,
  JT_SLOTS,
  JT_TOP,
  jobTableFor,
  KBUMP,
  kdataEndFor,
  KFAULTS,
  KFAULT_LATE,
  MAX_LCORES,
  PCB,
  PCBS,
  POOL,
  POOL3,
  RESERVED_FRAME,
  SETS_AT,
} from './layout';
export { CORE_WORDS_END, DATA_END_MANY, placesFor } from './places';
export { SEQ_LEFT } from './many';

const assembled = assemble(kernelSource({ paged: false, pre: false, smp: false, thr: false }));
const assembledPaged = assemble(kernelSource({ paged: true, pre: false, smp: false, thr: false }));
const assembledPre = assemble(kernelSource({ paged: true, pre: true, smp: false, thr: false }));
const assembledSmp = assemble(kernelSource({ paged: true, pre: false, smp: true, thr: false }));
const assembledPreSmp = assemble(kernelSource({ paged: true, pre: true, smp: true, thr: false }));
const assembledThr = assemble(kernelSource({ paged: true, pre: true, smp: true, thr: true }));
const assembledPreMany = assemble(kernelSource({ paged: true, pre: true, smp: true, thr: false, wide: true }));
const assembledThrMany = assemble(kernelSource({ paged: true, pre: true, smp: true, thr: true, wide: true }));
/** The kernel image (words); its first word is at KERNEL_BASE. */
export const KERNEL_IMAGE: Uint32Array = assembled.program;
export const KERNEL_IMAGE_PAGED: Uint32Array = assembledPaged.program;
export const KERNEL_IMAGE_PRE: Uint32Array = assembledPre.program;
/** The OS 2 kernel for a multicore CPU: the paged kernel plus core 1's part. */
export const KERNEL_IMAGE_SMP: Uint32Array = assembledSmp.program;
/** The OS 3 kernel for a CPU with several logical cores: every core runs programs. */
export const KERNEL_IMAGE_PRE_SMP: Uint32Array = assembledPreSmp.program;
/** The OS 4 kernel: the multicore OS 3 plus threaded jobs (several contexts of one job in one address space). */
export const KERNEL_IMAGE_THR: Uint32Array = assembledThr.program;
/** The kernels of OS 3 and OS 4 for a server with more than eight logical cores (places.ts). */
const KERNEL_IMAGE_PRE_MANY: Uint32Array = assembledPreMany.program;
const KERNEL_IMAGE_THR_MANY: Uint32Array = assembledThrMany.program;
export const KERNEL_SYMBOLS: ReadonlyMap<string, number> = assembled.symbols;
/** The kernel an OS tier boots: OS 1 guards itself with the protection unit, OS 2 and up are paged. `wide`: OS 3 and 4 on more than eight logical cores. */
export const kernelImageFor = (tier: number, smp = false, wide = false): Uint32Array => {
  if (wide && tier >= 3) {
    return tier >= 4 ? KERNEL_IMAGE_THR_MANY : KERNEL_IMAGE_PRE_MANY;
  }
  if (tier >= 4) {
    return KERNEL_IMAGE_THR;
  }
  if (tier >= 3) {
    return smp ? KERNEL_IMAGE_PRE_SMP : KERNEL_IMAGE_PRE;
  }
  if (smp && tier === 2) {
    return KERNEL_IMAGE_SMP;
  }
  return tier >= 2 ? KERNEL_IMAGE_PAGED : KERNEL_IMAGE;
};

/** Stops the build when `ok` is false: the boot ROM and the CPU jump to fixed places in the kernel. */
const must = (ok: boolean, message: string): void => {
  if (!ok) {
    throw new Error(message);
  }
};
must(KERNEL_SYMBOLS.get('k_done_vec') === 4, 'kernel: k_done_vec must be at KERNEL_BASE + 4');
must(KERNEL_SYMBOLS.get('k_fault_vec') === 8, 'kernel: k_fault_vec must be at KERNEL_BASE + 8');
for (const [name, a] of [
  ['', assembled],
  ['paged ', assembledPaged],
  ['preemptive ', assembledPre],
  ['multicore preemptive ', assembledPreSmp],
  ['threaded ', assembledThr],
  ['server ', assembledPreMany],
  ['threaded server ', assembledThrMany],
] as const) {
  must(a.symbols.get('k_pf_vec') === 12, `${name}kernel: k_pf_vec must be at KERNEL_BASE + 12`);
}
must(
  assembledSmp.symbols.get('k_sec_vec') === KERNEL_SECONDARY - KERNEL_BASE &&
    assembledSmp.symbols.get('k_pf1_vec') === KERNEL_PAGEFAULT1 - KERNEL_BASE,
  "kernel: the second core's vectors are at KERNEL_BASE + 20 and + 24",
);
must(
  assembledPre.symbols.get('k_timer_vec') === 16 && assembledPreSmp.symbols.get('k_timer_vec') === 16,
  'kernel: k_timer_vec must be at KERNEL_BASE + 16',
);
must(
  assembledPreSmp.symbols.get('k_sec_vec') === KERNEL_SECONDARY - KERNEL_BASE &&
    assembledPreSmp.symbols.get('k_tvec0') === KERNEL_TVEC - KERNEL_BASE &&
    assembledPreSmp.symbols.get('k_pvec0') === KERNEL_PVEC - KERNEL_BASE,
  'kernel: the multicore OS 3 vectors are at KERNEL_SECONDARY, KERNEL_TVEC and KERNEL_PVEC',
);
must(KERNEL_BASE === OS_HEADER_BASE + BLOCK_BYTES, 'kernel must follow the header block');
for (const [name, a] of [
  ['OS 1', assembled],
  ['OS 2', assembledPaged],
  ['OS 2 multicore', assembledSmp],
  ['OS 3', assembledPre],
  ['OS 3 multicore', assembledPreSmp],
  ['OS 4', assembledThr],
  ['OS 3 on a server', assembledPreMany],
  ['OS 4 on a server', assembledThrMany],
] as const) {
  // the preemptive kernels end with their boot, which is used once: only that part may reach into the network card's area (`bootLastAsm`)
  const boot = a.symbols.get('kmain') ?? 0;
  const resident = KERNEL_BASE + (boot > a.program.length * 2 ? boot : a.program.length * 4);
  must(resident <= NICA, `kernel: ${name} overlaps the network card's area by ${resident - NICA} bytes`);
  must(KERNEL_BASE + a.program.length * 4 <= KDATA_BASE, `kernel: ${name} overlaps its data`);
}

for (const [tier, smp] of [
  [1, false],
  [2, false],
  [2, true],
  [3, false],
  [3, true],
] as const) {
  must(kdataEndFor(tier, smp) <= KDATA_LIMIT, `kernel: the data of OS ${tier} overlaps the stack pages of a program`);
}
must(
  DATA_END_MANY <= MANY.stubs && MANY.stubs + MANY.cores * STUB_BYTES <= KSTK,
  "kernel: a server's data, its stubs and the stack overlap",
);
must(
  assembledThrMany.symbols.get('k_sec_vec') === KERNEL_SECONDARY - KERNEL_BASE,
  'kernel: the entry of the other cores is at KERNEL_SECONDARY',
);

export interface BootParams {
  /** Jobs the queue may hold (already bounded by the OS tier and the disk space). */
  queueSlots: number;
  /** Programs that may run at once (1 for v1; the kernel checks it before starting a job). */
  programSlots: number;
  /** A server: the contexts that jobs of several threads fill at most (its logical cores). A thread that waits at a barrier for one with no core only burns time. */
  threadSlots?: number;
  /** OS 4 on a PC: the first so many logical cores take any program, the others only the extra threads of a job of several threads. Absent: all take any. */
  jobCores?: number;
  /** First block of the job spool and the blocks each queue slot gets. */
  spoolLba: number;
  spoolBlocks: number;
  /** The first spool block of each queue slot, drive tag in the top byte (see `OS_SPOOL_MAP`). Absent: the slots follow one another from `spoolLba` on the OS drive. */
  spoolMap?: number[];
  tier: number;
  /** The multicore image: OS 2 hands jobs to core 1, OS 3 schedules programs on every logical core. */
  smp?: boolean;
  /** The image of a server with more than eight logical cores. */
  wide?: boolean;
}

/** Blocks the boot image of an OS tier takes: the header block plus the kernel. */
export const bootBlocksFor = (tier: number, smp = false, wide = false): number =>
  1 + Math.ceil((kernelImageFor(tier, smp, wide).length * 4) / BLOCK_BYTES);
/** Blocks the OS 1 boot image takes. */
export const BOOT_BLOCKS = bootBlocksFor(1);

const isHeaderKey = (k: string): k is keyof typeof OS_HEADER => k in OS_HEADER;

/** The boot area of the disk: block 0 is the header, then the kernel image (padded to whole blocks). */
export function bootImage(p: BootParams): Uint8Array {
  const image = kernelImageFor(p.tier, p.smp, p.wide),
    blocks = bootBlocksFor(p.tier, p.smp, p.wide);
  const out = new Uint8Array(blocks * BLOCK_BYTES);
  const w = new DataView(out.buffer);
  const header: Record<keyof typeof OS_HEADER, number> = {
    MAGIC: OS_MAGIC,
    TOTAL_BLOCKS: blocks,
    QUEUE_SLOTS: p.queueSlots,
    PROGRAM_SLOTS: p.programSlots,
    SPOOL_LBA: p.spoolLba,
    SPOOL_BLOCKS: p.spoolBlocks,
    TIER: p.tier,
    THREAD_SLOTS: p.threadSlots ?? (p.tier === 4 && p.wide !== true ? (1 << (p.jobCores ?? MAX_LCORES)) - 1 : 0),
  };
  for (const k of Object.keys(OS_HEADER).filter((key) => isHeaderKey(key))) {
    w.setUint32(4 * OS_HEADER[k], header[k] >>> 0, true);
  }
  for (let i = 0; i < JT_SLOTS; i++) {
    w.setUint32(4 * (OS_SPOOL_MAP + i), (p.spoolMap?.[i] ?? p.spoolLba + i * p.spoolBlocks) >>> 0, true);
  }
  for (const [i, word] of image.entries()) {
    w.setUint32(BLOCK_BYTES + 4 * i, word, true);
  }
  return out;
}
