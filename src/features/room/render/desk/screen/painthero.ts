// The one picture on each OS's desk: what makes that OS different, in large shapes. The resident OS has one program and beats with it, the
// paged one shows its pages, the preemptive one shares the time out in slices, the multicore one fills its cores. A graphics card's frame has
// its own panel (`paintFrame`).
import { frameColor } from '../framemodel';
import type * as frameTypes from '../framemodel';
import { box, put } from './kit';
import type { OsDesk } from './osdesk';
import type { Box, Ctx, Look } from './types';

interface Grid {
  cols: number;
  rows: number;
  gap: number;
}

/** Cell `i` of a grid laid over `at`. */
function cell(at: Box, { cols, rows, gap }: Grid, i: number): Box {
  const w = (at.w - gap * (cols - 1)) / cols,
    h = (at.h - gap * (rows - 1)) / rows;
  return { x: at.x + (i % cols) * (w + gap), y: at.y + Math.floor(i / cols) * (h + gap), w, h };
}

/** Twelve blocks that fill one a second while the program runs. */
function beats(c: Ctx, m: OsDesk, { at, l }: { at: Box; l: Look }): void {
  const g = { cols: 12, rows: 1, gap: 18 },
    lit = m.running.length > 0 ? m.beat + 1 : 0;
  for (let i = 0; i < 12; i++) {
    box(c, cell(at, g, i), { fill: i < lit ? l.accent : l.tile, r: 14 });
  }
}

/** The memory as 96 pages: the OS's own, the programs', free. */
function pages(c: Ctx, m: OsDesk, { at, l }: { at: Box; l: Look }): void {
  const g = { cols: 24, rows: 4, gap: 10 },
    sys = Math.round(m.memory.sys * 96),
    end = sys + Math.round(m.memory.used * 96);
  for (let i = 0; i < 96; i++) {
    const used = i < end ? l.accent : l.tile;
    box(c, cell(at, g, i), { fill: i < sys ? l.dim : used, r: 7 });
  }
}

/** One lane a program, the slices of time dealt out in turn. */
function slices(c: Ctx, m: OsDesk, { at, l }: { at: Box; l: Look }): void {
  const n = Math.max(1, Math.min(4, m.running.length)),
    g = { cols: 12, rows: n, gap: 16 };
  for (let lane = 0; lane < n; lane++) {
    for (let i = 0; i < 12; i++) {
      const on = m.running.length > 0 && (i + m.beat) % n === lane;
      box(c, cell(at, g, lane * 12 + i), { fill: on ? l.accent : l.tile, r: 18 });
    }
  }
}

/** A tile for each core: working, waiting, parked. */
function cores(c: Ctx, m: OsDesk, { at, l }: { at: Box; l: Look }): void {
  const n = Math.max(1, m.cores.length),
    rows = n > 8 ? 2 : 1,
    g = { cols: Math.ceil(n / rows), rows, gap: 18 };
  for (const [i, state] of m.cores.entries()) {
    const b = cell(at, g, i),
      busy = state === 'busy';
    c.globalAlpha = state === 'parked' ? 0.4 : 1;
    box(c, b, { fill: busy ? l.accent : l.tile, r: 18 });
    put(c, String(i), {
      x: b.x + b.w / 2,
      y: b.y + b.h / 2 + 26,
      size: 72,
      ink: busy ? l.on : l.dim,
      align: 'center',
      max: b.w - 16,
    });
    c.globalAlpha = 1;
  }
}

const HEROES = [beats, pages, slices, cores] as const;

/** The picture of the OS `m` in the box `at`. */
export function paintHero(c: Ctx, m: OsDesk, o: { at: Box; l: Look }): void {
  (HEROES[Math.max(1, Math.min(HEROES.length, m.tier)) - 1] ?? beats)(c, m, o);
}

/** What the graphics card draws, as large as `at` lets it, and its frame number under it. */
export function paintFrame(c: Ctx, f: frameTypes.FrameModel, { at, l }: { at: Box; l: Look }): void {
  const k = Math.min(at.w / f.cols, (at.h - 70) / f.rows),
    x = at.x + at.w - k * f.cols;
  for (const [i, v] of f.cells.entries()) {
    c.fillStyle = frameColor(v);
    c.fillRect(x + (i % f.cols) * k, at.y + Math.floor(i / f.cols) * k, k + 0.5, k + 0.5);
  }
  put(c, `FRAME ${f.seq}`, { x, y: at.y + k * f.rows + 60, size: 52, ink: l.ink });
  put(c, f.state, {
    x: at.x + at.w,
    y: at.y + k * f.rows + 60,
    size: 52,
    ink: f.state === 'FAULT' ? l.tones.bad : l.dim,
    align: 'right',
  });
}
