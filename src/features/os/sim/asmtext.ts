// Asm text helpers for the boot ROM and the kernel: packed word stores to the text display.

import { DISPLAY_COLS, JobState } from '@/core/sim/memmap';

export const ROW = DISPLAY_COLS;
/** Display row of the status line (the ROM and the kernel both write it). */
export const STATUS_ROW = 5;

/**
 * Packed word stores of `text` at byte offset `off` from the register `base` (the display base). NUL bytes are
 * skipped placeholders. Clobbers t0.
 */
export function textStores(off: number, text: string, base = 's0'): string[] {
  if (off % 4 !== 0) {
    throw new RangeError('text must start on a word boundary');
  }
  const out: string[] = [];
  for (let w = 0; w * 4 < text.length; w++) {
    let val = 0;
    let any = false;
    for (let i = 0; i < 4; i++) {
      const c = text.codePointAt(w * 4 + i) ?? 0;
      if (c !== 0) {
        val |= c << (8 * i);
        any = true;
      }
    }
    if (any) {
      out.push(`  li t0, ${val >>> 0}`, `  sw t0, ${off + 4 * w}(${base})`);
    }
  }
  return out;
}

/** Status line, always 12 characters so each text fully replaces the last. */
export function status(text: string, base = 's0'): string[] {
  return textStores(STATUS_ROW * ROW, text.padEnd(12), base);
}

/** The registers of a word copy loop: it copies from `from` to `to` and ends when `from` reaches `end`; `tmp` is clobbered. */
type CopyRegs = readonly [from: string, to: string, end: string, tmp: string];
/** A word copy loop (advances `from` and `to`). */
export const copy = (label: string, [from, to, end, tmp]: CopyRegs): string[] => [
  `${label}:`,
  `  lw ${tmp}, 0(${from})`,
  `  sw ${tmp}, 0(${to})`,
  `  addi ${from}, ${from}, 4`,
  `  addi ${to}, ${to}, 4`,
  `  bne ${from}, ${end}, ${label}`,
];

/** Clears `words` words from `at` on without a loop. */
export const clearWords = (at: string, words: number): string[] =>
  Array.from({ length: words }, (_, k) => `  sw zero, ${4 * k}(${at})`);
/** A copy of `words` words from `from` to `to` without a loop. */
export const copyRow = ([from, to, tmp]: readonly [string, string, string], words: number): string[] =>
  Array.from({ length: words }, (_, k) => [`  lw ${tmp}, ${4 * k}(${from})`, `  sw ${tmp}, ${4 * k}(${to})`]).flat();

/**
 * The queued job in slot `slot` is this kernel's to run from here on: its state becomes Running, and `out` is 0 when the game took the job back since `krun` chose it. One atomic step: the game
 * takes a job back between two instructions, and only while its state is Queued, so either it sees Running and leaves the job alone, or the kernel sees 0 and starts nothing.
 */
export const claimJob = (slot: string, out: string): string[] => [
  `  li ${out}, ${JobState.Running}`,
  `  amoswap ${out}, ${out}, (${slot})`,
];
