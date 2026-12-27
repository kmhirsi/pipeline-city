// What the machine's own text (the PCH's POST, its key loader, a job's output: `snapshot.display`) says, taken apart for a clear layout: the
// maker's line, the checks that passed, the one state that counts, and the lines that belong to it. Pure; the words are the sim's own.

import type { FirmwareModel, Tone } from './types';

/** The states the boot ROM writes (`pch/rom.ts`) and the one of a stopped CPU (`machineTick.ts`), and how each reads. */
const STATES: Partial<Record<string, Tone>> = {
  'NO BOOT MEDIA': 'warn',
  'BOOTING OS': 'plain',
  'LOADING JOB': 'plain',
  'RUNNING JOB': 'plain',
  WRITING: 'plain',
  'JOB DONE': 'ok',
  'MACHINE HALTED': 'bad',
};
const FAILED = 'POST FAILED',
  /** The most lines under the state, and the widest one. */
  LINES = 6,
  COLS = 36,
  STEPS = 24;

/** A line cut into pieces the screen can hold. */
function wrap(line: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < line.length; i += COLS) {
    out.push(line.slice(i, i + COLS).trim());
  }
  return out;
}

/** The boot's progress in steps (a finer one would draw the screen again for less than the eye sees). */
export const stepped = (k: number): number => Math.round(Math.max(0, Math.min(1, k)) * STEPS) / STEPS;

/** The firmware's screen for the text `display`; `progress` is null when nothing loads. */
export function firmwareModel(display: string, progress: number | null): FirmwareModel {
  const m: FirmwareModel = {
    kind: 'firmware',
    maker: '',
    checks: [],
    title: '',
    tone: 'plain',
    lines: [],
    progress: progress === null ? null : stepped(progress),
  };
  for (const [i, raw] of display.split('\n').entries()) {
    const line = raw.trim(),
      state = STATES[line];
    if (line === '') {
      continue;
    }
    if (i === 0 && line.includes('BIOS')) {
      m.maker = line;
    } else if (state !== undefined) {
      m.title = line;
      m.tone = state;
    } else if (line.startsWith(FAILED)) {
      m.title = FAILED;
      m.tone = 'bad';
      m.lines.push(...wrap(line.slice(FAILED.length).replace(/^[:\s]+/u, '')));
    } else if (line.endsWith(' OK')) {
      m.checks.push(line.slice(0, -3).trim());
    } else {
      m.lines.push(...wrap(line));
    }
  }
  m.lines = m.lines.slice(-LINES);
  return m;
}
