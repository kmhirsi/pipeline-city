// Where the preemptive kernels keep the tables that grow with the logical cores: the contexts, the cores' blocks, the sets of page tables.
// A PC has at most eight logical cores (`FEW`). A server has up to 32 (`MANY`), and its kernel is an image of its own, so that the PC's stays as it is, word for word.

import { KDATA_BASE, PAGED_TABLES } from '@/core/sim/memmap';
import {
  CARD_OF,
  FRAMES_PER_BLOCK,
  FREE_FRAMES,
  IDLEP,
  JOB_FRAMES,
  JOB_FRAMES_SMP,
  KERNEL_PCB,
  KMIGR,
  KSCR,
  KSCR_SMP,
  LOCK3,
  MAX_LCORES,
  OS_FRAMES_END,
  PCB,
  PCBS,
  PCORE,
  PCORE_BYTES,
  POOL_FIRST_FRAME,
  SETS_AT,
  SETS_END,
  SET_BYTES,
  SET_OWNERS,
  TABLE_SETS,
} from './layout';

export interface Places {
  /** Logical cores the image runs on. */
  cores: number;
  /** Programs that can run at once: each has a context and a set of page tables. */
  contexts: number;
  /** The kernel's own context, after those of the programs. */
  kernelPcb: number;
  /** Where an interrupt on an idle core saves its registers. */
  idlePcb: number;
  /** The cores' blocks of scratch words (`PCORE`). */
  coreBlocks: number;
  /** kstart's scratch words. */
  scratch: number;
  /** The big kernel lock. */
  lock: number;
  /** The migrations (`KMIGR`). */
  migrations: number;
  /** The first frame of each job's list, then the count of free frames. */
  jobFrames: number;
  /** The owner of each set of page tables, and the card of its job. */
  setOwners: number;
  cardOf: number;
  setsEnd: number;
  /** The first frame above the OS's own, and the first frame of the 16K blocks. */
  osFramesEnd: number;
  poolFirstFrame: number;
  /** Where the boot writes the entry stubs of the cores, 0: they are in the image. */
  stubs: number;
  /** What only a server's kernel keeps, so that its scans stay short. */
  many: ManyWords | null;
}

/** The words that spare a server's kernel most of its walks through the tables. */
export interface ManyWords {
  /** OS 4: the end of the contexts in use (the scheduler's look stops there), and how many are. */
  top: number;
  used: number;
  /** Not 0: a 16K block may be clean. */
  clean: number;
  /** The jobs that can start, and the network jobs that have a result to send. */
  queue: Ring;
  done: Ring;
  /** The job slot of each network job, by the low bits of its key (`RING` words). Not 0 in `clash`: two jobs at once had the same bits, so one of them is not there. */
  flows: number;
  clash: number;
}
/** A queue of job slots: `RING` words at `at` (0: none) and its two ends. */
export interface Ring {
  at: number;
  head: number;
  tail: number;
}
/** More than the job table has slots. */
export const RING = 64;

/** The image for one logical core: the words of the others are not used. */
const ONE: Places = {
  cores: 1,
  contexts: TABLE_SETS,
  kernelPcb: KERNEL_PCB,
  idlePcb: IDLEP,
  coreBlocks: PCORE,
  scratch: KSCR,
  lock: LOCK3,
  migrations: KMIGR,
  jobFrames: JOB_FRAMES,
  setOwners: SET_OWNERS,
  cardOf: CARD_OF,
  setsEnd: SETS_END,
  osFramesEnd: OS_FRAMES_END,
  poolFirstFrame: POOL_FIRST_FRAME,
  stubs: 0,
  many: null,
};

const FEW: Places = { ...ONE, cores: MAX_LCORES, scratch: KSCR_SMP, jobFrames: JOB_FRAMES_SMP };

/** Logical cores of the largest server: two processors of eight cores with two threads. One interrupt mask (`INTC_REG.IPI`, `IDLE`) holds them. */
export const MANY_CORES = 32;
/** The bytes of a core's two entry stubs (timer, page fault): three instructions each. */
export const STUB_BYTES = 24;

const many = (): Places => {
  const kernelPcb = PCBS + MANY_CORES * PCB.BYTES,
    scratch = kernelPcb + 2 * PCB.BYTES,
    lock = scratch + 64,
    jobFrames = lock + 8,
    own = jobFrames + FREE_FRAMES + 4;
  const ring = PAGED_TABLES + MANY_CORES * PCORE_BYTES;
  const setsEnd = SETS_AT + MANY_CORES * SET_BYTES;
  return {
    cores: MANY_CORES,
    contexts: MANY_CORES,
    kernelPcb,
    idlePcb: kernelPcb + PCB.BYTES,
    coreBlocks: PAGED_TABLES, // the page that OS 2 has its tables in
    scratch,
    lock,
    migrations: lock + 4,
    jobFrames,
    setOwners: KDATA_BASE + 0x3_00, // after the lists of the jobs' blocks
    cardOf: KDATA_BASE + 0x3_80,
    setsEnd,
    osFramesEnd: setsEnd >> 8,
    poolFirstFrame: ((setsEnd >> 8) + FRAMES_PER_BLOCK - 1) & ~(FRAMES_PER_BLOCK - 1),
    stubs: 0xf9_00,
    many: {
      top: own,
      used: own + 4,
      clean: own + 8,
      clash: own + 12,
      queue: { at: ring, head: own + 16, tail: own + 20 },
      done: { at: ring + 4 * RING, head: own + 24, tail: own + 28 },
      flows: ring + 8 * RING,
    },
  };
};
export const MANY: Places = many();

/** The end of the server kernel's data. It may use the stack pages' frames (0xf000 up), because the programs' page tables do not map them. */
export const DATA_END_MANY = MANY.jobFrames + FREE_FRAMES + 4 + 32;

/** The end of the cores' own words and of the three rings behind them. */
export const CORE_WORDS_END = PAGED_TABLES + MANY_CORES * PCORE_BYTES + 3 * 4 * RING;

/** What a kernel image is built for: one logical core, a PC's few, or a server's many. */
export const placesFor = (smp: boolean, wide: boolean): Places => {
  if (wide) {
    return MANY;
  }
  return smp ? FEW : ONE;
};
