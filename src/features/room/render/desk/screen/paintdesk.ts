// An OS's desk on the graphics monitor (1600 x 900): the OS's name and its state at the top, one headline a player reads across the room, the
// OS's own picture under it, what waits at the right, and at the foot three facts, or the one thing to do with a key.
import { box, ground, put, W, X0, X1 } from './kit';
import { lookOf, osLockup, toneInk } from './looks';
import type { OsDesk, WaitRow } from './osdesk';
import { paintFrame, paintHero } from './painthero';
import type { Box, Ctx, Look } from './types';

const H = 900,
  FOOT = 744,
  /** Where the right column starts, when there is one. */
  SPLIT = 890,
  /** Where a graphics card's picture starts. */
  PICTURE = 920,
  /** The most rows it holds: few, so that the room view reads them; their height and step. */
  ROWS = 3,
  ROW_H = 156,
  ROW_STEP = 176;

/** The state in a pill at the top right, lit while something works. */
function pill(c: Ctx, m: OsDesk, l: Look): void {
  const works = m.status !== 'READY',
    b = { x: X1 - 330, y: 40, w: 330, h: 84 };
  box(c, b, { fill: works ? l.accent : l.tile, r: 42 });
  put(c, m.status, {
    x: b.x + b.w / 2,
    y: b.y + 60,
    size: 52,
    ink: works ? l.on : l.ink,
    align: 'center',
    max: b.w - 50,
  });
}

function waitRow(c: Ctx, r: WaitRow, { at, l }: { at: Box; l: Look }): void {
  box(c, at, { fill: l.tile, r: 16 });
  put(c, r.label, { x: at.x + 28, y: at.y + 105, size: 82, ink: l.ink, max: at.w - 240 });
  put(c, r.state, {
    x: at.x + at.w - 28,
    y: at.y + 105,
    size: 62,
    ink: r.done ? toneInk(l, 'ok', l.ink) : l.dim,
    align: 'right',
  });
}

/** What waits, in order; the last row counts the ones that do not fit. */
function waiting(c: Ctx, m: OsDesk, l: Look): void {
  const over = m.waiting.length > ROWS,
    shown = m.waiting.slice(0, over ? ROWS - 1 : ROWS);
  for (const [i, r] of shown.entries()) {
    waitRow(c, r, { at: { x: SPLIT, y: 180 + i * ROW_STEP, w: X1 - SPLIT, h: ROW_H }, l });
  }
  if (over) {
    const y = 180 + shown.length * ROW_STEP + 105;
    put(c, `+${m.waiting.length - shown.length} MORE`, { x: SPLIT + 28, y, size: 82, ink: l.dim });
  }
}

function footer(c: Ctx, m: OsDesk, l: Look): void {
  if (m.prompt) {
    box(c, { x: 0, y: FOOT, w: W, h: H - FOOT }, { fill: toneInk(l, m.prompt.tone, l.accent) });
    put(c, m.prompt.text, { x: W / 2, y: FOOT + 106, size: 88, ink: l.on, align: 'center', max: X1 - X0 });
    return;
  }
  box(c, { x: X0, y: FOOT, w: X1 - X0, h: 4 }, { fill: l.tile });
  const step = (X1 - X0) / 3;
  for (const [i, f] of m.facts.entries()) {
    const x = X0 + i * step;
    put(c, f.label, { x, y: FOOT + 100, size: 44, ink: l.dim });
    put(c, f.text, {
      x: x + step - 60,
      y: FOOT + 104,
      size: 82,
      ink: toneInk(l, f.tone, l.ink),
      align: 'right',
      max: 260,
    });
  }
}

/** Draws the desk of the OS `m`. */
export function paintDesk(c: Ctx, m: OsDesk): void {
  const l = lookOf(m.tier),
    east = m.waiting.length > 0 ? SPLIT - 60 : X1,
    w = (m.picture ? PICTURE - 60 : east) - X0;
  ground(c, H, l.bg);
  osLockup(c, m, { at: { x: X0, y: 48, s: 68 }, look: l });
  pill(c, m, l);
  put(c, m.head, { x: X0, y: 352, size: 200, ink: l.ink, max: w });
  put(c, m.sub, { x: X0, y: 446, size: 66, ink: l.dim, max: w });
  paintHero(c, m, { at: { x: X0, y: 510, w, h: 180 }, l });
  if (m.picture) {
    paintFrame(c, m.picture, { at: { x: PICTURE, y: 184, w: X1 - PICTURE, h: 500 }, l });
  } else {
    waiting(c, m, l);
  }
  footer(c, m, l);
}
