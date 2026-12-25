// The look of each OS on the monitor: its colours and its mark. Every OS is invented and has one idea that its mark, its colour and its picture
// (`painthero.ts`) share: the resident one a single lit cell, the paged one sheets, the preemptive one slices of time, the multicore one a grid.
import { box, put } from './kit';
import type { Ctx, Look, Square, Tone } from './types';

/** The three tones on a dark ground, and on a light one. */
const NIGHT = { ok: '#6dffa6', warn: '#ffc247', bad: '#ff3049' },
  DAY = { ok: '#0b7340', warn: '#96480a', bad: '#b8122f' };

const LOOKS: readonly [Look, ...Look[]] = [
  {
    bg: '#2b1805',
    ink: '#ffefd2',
    dim: '#d3a260',
    accent: '#ffc247',
    tile: '#4d2f0d',
    on: '#1b0f03',
    mono: '#ffc247',
    tones: NIGHT,
  },
  {
    bg: '#053a33',
    ink: '#e0fff3',
    dim: '#86cdb6',
    accent: '#6dffa6',
    tile: '#0d594e',
    on: '#032522',
    mono: '#6dffa6',
    tones: NIGHT,
  },
  {
    bg: '#2a1c6c',
    ink: '#f2eeff',
    dim: '#b5a8ea',
    accent: '#ff9ce9',
    tile: '#46329e',
    on: '#1a1048',
    mono: '#c3b2ff',
    tones: NIGHT,
  },
  {
    bg: '#a3b9d4',
    ink: '#0d1c36',
    dim: '#465f82',
    accent: '#1463d2',
    tile: '#e6eef7',
    on: '#f3f8ff',
    mono: '#a9dcff',
    tones: DAY,
  },
];

/** The look of an OS of this tier (a tier past the last takes the last's). */
export const lookOf = (tier: number): Look => LOOKS[Math.max(1, Math.min(LOOKS.length, tier)) - 1] ?? LOOKS[0];

/** The firmware's look (no OS): the board's own navy. */
export const FIRMWARE: Look = {
  bg: '#0a132b',
  ink: '#e2eaff',
  dim: '#8c9bc6',
  accent: '#3be3ff',
  tile: '#18245c',
  on: '#04060f',
  mono: '#dbe5ff',
  tones: NIGHT,
};

/** The ink of a tone; plain is `plain`. */
export const toneInk = (l: Look, tone: Tone, plain: string): string => (tone === 'plain' ? plain : l.tones[tone]);

type Colours = Pick<Look, 'ink' | 'accent'>;

/** One lit cell in a frame: one program, always resident. */
function resident(c: Ctx, { x, y, s }: Square, k: Colours): void {
  c.strokeStyle = k.ink;
  c.lineWidth = s * 0.11;
  c.beginPath();
  c.roundRect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.24);
  c.stroke();
  box(c, { x: x + s * 0.32, y: y + s * 0.32, w: s * 0.36, h: s * 0.36 }, { fill: k.accent, r: s * 0.08 });
}

/** Three sheets, the front one lit. */
function paged(c: Ctx, { x, y, s }: Square, k: Colours): void {
  for (const [i, fill] of [k.ink, k.ink, k.accent].entries()) {
    c.globalAlpha = i === 0 ? 0.45 : 1;
    box(c, { x: x + s * (0.4 - 0.2 * i), y: y + s * 0.2 * i, w: s * 0.6, h: s * 0.16 }, { fill, r: s * 0.04 });
    if (i === 2) {
      box(c, { x, y: y + s * 0.4, w: s * 0.6, h: s * 0.6 }, { fill, r: s * 0.08 });
    }
    c.globalAlpha = 1;
  }
}

/** Four slices of time, one longer than the rest. */
function sliced(c: Ctx, { x, y, s }: Square, k: Colours): void {
  for (const [i, h] of [0.5, 1, 0.66, 0.84].entries()) {
    const fill = i === 1 ? k.accent : k.ink;
    box(c, { x: x + s * 0.27 * i, y: y + s * (1 - h), w: s * 0.18, h: s * h }, { fill, r: s * 0.09 });
  }
}

/** Nine cores, the diagonal lit. */
function gridded(c: Ctx, { x, y, s }: Square, k: Colours): void {
  for (let i = 0; i < 9; i++) {
    const col = i % 3,
      row = Math.floor(i / 3),
      at = { x: x + s * 0.36 * col, y: y + s * 0.36 * row, w: s * 0.28, h: s * 0.28 };
    box(c, at, { fill: col === row ? k.accent : k.ink, r: s * 0.06 });
  }
}

const MARKS = [resident, paged, sliced, gridded] as const;

/** The mark of an OS of this tier in the square `at`. */
export function drawOsMark(c: Ctx, tier: number, { at, look }: { at: Square; look: Colours }): void {
  (MARKS[Math.max(1, Math.min(MARKS.length, tier)) - 1] ?? resident)(c, at, look);
}

/** The mark and the name of an OS, side by side; the mark `at.s` tall. */
export function osLockup(c: Ctx, os: { tier: number; name: string }, { at, look }: { at: Square; look: Look }): void {
  drawOsMark(c, os.tier, { at, look });
  put(c, os.name, {
    x: at.x + at.s * 1.45,
    y: at.y + at.s * 0.84,
    size: at.s * 0.92,
    ink: look.ink,
    max: 960,
  });
}
