// An OS's desk on the text monitor (1600 x 1000): one ink on black in a fixed-width face, as a terminal has it. The name in an inverse bar, the
// headline, the jobs as rows, the facts on one line; an inverse bar at the foot says what to do with a key. The ink is the OS's.
import { box, ground, put, W, X0, X1 } from './kit';
import { lookOf } from './looks';
import type { OsDesk } from './osdesk';
import type { Ctx } from './types';

const H = 1000,
  ON = '#05070c',
  BAR = 128,
  WIDE = X1 - X0,
  /** The most job rows. */
  ROWS = 4;

/** The jobs: the ones that run when there are several, then what waits. */
function rowsOf(m: OsDesk): { label: string; state: string }[] {
  const many = m.running.length > 1 ? m.running.map((r) => ({ label: r.label, state: r.time })) : [],
    all = [...many, ...m.waiting];
  return all.length > ROWS ? [...all.slice(0, ROWS - 1), { label: `+${all.length - ROWS + 1} MORE`, state: '' }] : all;
}

/** A bar in the ink with the text cut out of it. */
function inverse(c: Ctx, y: number, { ink, left, right = '' }: { ink: string; left: string; right?: string }): void {
  box(c, { x: 0, y, w: W, h: BAR }, { fill: ink });
  put(c, left, { x: X0, y: y + 90, size: 74, ink: ON, max: right === '' ? WIDE : WIDE - 460, mono: true });
  put(c, right, { x: X1, y: y + 90, size: 74, ink: ON, align: 'right', mono: true });
}

/** Draws the desk of the OS `m`. */
export function paintText(c: Ctx, m: OsDesk): void {
  const ink = lookOf(m.tier).mono;
  ground(c, H, ON);
  inverse(c, 0, { ink, left: m.name, right: m.status });
  put(c, m.head, { x: X0, y: 330, size: 180, ink, max: WIDE, mono: true });
  if (m.running.length < 2) {
    put(c, m.sub, { x: X0, y: 440, size: 74, ink, max: WIDE, mono: true });
  }
  for (const [i, r] of rowsOf(m).entries()) {
    const y = 560 + i * 88;
    put(c, r.label, { x: X0, y, size: 70, ink, max: WIDE - 330, mono: true });
    put(c, r.state, { x: X1, y, size: 70, ink, align: 'right', mono: true });
  }
  if (m.prompt) {
    inverse(c, H - BAR, { ink, left: m.prompt.text });
    return;
  }
  const facts = m.facts.map((f) => `${f.label} ${f.text}`).join('   ');
  put(c, facts, { x: X0, y: H - 52, size: 66, ink, max: WIDE, mono: true });
}
