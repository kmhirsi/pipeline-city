// Small pieces of kernel assembly that several parts of the kernel share.

import { assemble } from '../../../cpu/sim/asm';
import { KSLOT_BYTES, OS_HEADER, OS_HEADER_BASE, PCH_REG } from '@/core/sim/memmap';
import { JT_TOP, PCB } from './layout';

/** The end of the job table in use: `base` (holding the table's start) + the queue length of the header x 64 bytes. Only the slots the spool map covers are ever used. */
const jtEnd = (end: string, base: string): string[] => [
  `  li ${end}, ${OS_HEADER_BASE + 4 * OS_HEADER.QUEUE_SLOTS}`,
  `  lw ${end}, 0(${end})`,
  `  slli ${end}, ${end}, 6`,
  `  add ${end}, ${end}, ${base}`,
];
/** How a tier's kernel walks its job table. */
export interface JobTable {
  /** The end of the slots a scan has to look at. */
  used: (end: string, base: string) => string[];
  /** The end of the slots a search for a free one has to look at (clobbers t2). */
  room: (end: string, base: string) => string[];
  /** A slot was taken (clobbers t1 and t2). */
  taken: (slot: string) => string[];
}
/** The tiers with 16 slots look at all of them; OS 3 and up have more, and keep where the last one in use is (`JT_TOP`). */
export const jobTableWalk = (pre: boolean): JobTable =>
  pre
    ? {
        used: (end) => [`  lw ${end}, ${JT_TOP}(zero)`],
        room: (end, base) => [
          ...jtEnd(end, base),
          `  lw t2, ${JT_TOP}(zero)`,
          `  addi t2, t2, ${KSLOT_BYTES}`, // one more, if the table has it
          `  bge t2, ${end}, 8`,
          `  mv ${end}, t2`,
        ],
        taken: (slot) => [
          `  addi t1, ${slot}, ${KSLOT_BYTES}`,
          `  lw t2, ${JT_TOP}(zero)`,
          '  bge t2, t1, 8',
          `  sw t1, ${JT_TOP}(zero)`,
        ],
      }
    : { used: jtEnd, room: jtEnd, taken: () => [] };
export const H = (k: keyof typeof OS_HEADER): number => 4 * OS_HEADER[k];

export const setPhase = (p: number): string[] => [`  li t0, ${p}`, `  sw t0, ${PCH_REG.PHASE}(s0)`];

/** The registers a context saves, in PCB order. */
export const REGS: readonly string[] = [
  'ra',
  'sp',
  'a0',
  'a1',
  'a2',
  'a3',
  't0',
  't1',
  't2',
  't3',
  't4',
  's0',
  's1',
  's2',
  's3',
];
/** The offset of register `r` in a PCB. */
export const roff = (r: string): number => 4 * REGS.indexOf(r);

/** Goes to `no` unless the context at `pcb` can run: it has a job (the slot is set last), no core has it and it does not wait for memory (clobbers `tmp`). */
export const canRun = ([pcb, tmp]: readonly [string, string], no: string): string[] => [
  `  lw ${tmp}, ${PCB.SLOT}(${pcb})`,
  `  beq ${tmp}, zero, ${no}`,
  `  lw ${tmp}, ${PCB.CORE}(${pcb})`,
  `  bne ${tmp}, zero, ${no}`,
];

/** The word of one instruction. */
export const wordOf = (instruction: string): number => {
  const [word] = assemble(instruction).program;
  if (word === undefined) {
    throw new Error('kernel: the program is empty');
  }
  return word;
};
/** The nop that marks a threaded program (`addi zero, zero, T`) without its immediate: the kernel of OS 4 reads T from the program's first word. */
export const ADDI_OP = wordOf('addi zero, zero, 0');

/** Clears `lines` 16-byte lines from `at` + `from` on, with one line store each. */
export const clearRow = (at: string, from: number, lines: number): string[] =>
  Array.from({ length: lines }, (_, k) => `  fill zero, ${from + 16 * k}(${at})`);
/** Clears RAM from `at` up to `end` (a whole number of 64-byte blocks), four lines a pass; `at` ends at `end`. */
export const clearLines = (label: string, at: string, end: string): string[] => [
  `${label}:`,
  ...clearRow(at, 0, 4),
  `  addi ${at}, ${at}, 64`,
  `  bne ${at}, ${end}, ${label}`,
];
/** Clears the page at `at`, without a loop. */
export const clearPage = (at: string): string[] => clearRow(at, 0, 16);
/** The logical cores that take any program, a bit for each (OS 4 on a PC, `BootParams.jobCores`). */
export const JOB_CORES = OS_HEADER_BASE + 4 * OS_HEADER.THREAD_SLOTS;
/** t2 = the idle cores of them: one that takes no program is nearly always idle (clobbers t0). */
export const idleJobCores = [`  lw t0, ${JOB_CORES}(zero)`, '  and t2, t2, t0'];
