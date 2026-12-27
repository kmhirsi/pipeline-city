// For the tests of the cords that go through the room: points along a cord, how far it goes with nothing to hold it, and how near two cords come.
import type { Solid, V3 } from '@/core/render/three/rope';
import { DESK_TOP } from '@/features/room/render/three/roomplan';
import { DESK_Y } from '../layout/layout';
import type * as runs from './roomruns';

/** The most of a cord (units, about 22 cm) between two places that hold it. */
export const FREE = 4200;

/** Points every 50 units along the cord, each with how far along it is. */
export function walk(pts: readonly V3[]): { p: V3; s: number }[] {
  const out: { p: V3; s: number }[] = [];
  let s = 0;
  for (const [i, b] of pts.entries()) {
    const a = pts[i - 1] ?? b,
      l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      n = Math.max(1, Math.ceil(l / 50));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], s: s + l * t });
    }
    s += l;
  }
  return out;
}

const within = (p: V3, s: Solid): boolean => ([0, 1, 2] as const).every((j) => p[j] >= s.min[j] && p[j] <= s.max[j]);

/** The least distance between two cords. */
export function between(a: readonly V3[], b: readonly V3[]): number {
  const other = walk(b).map(({ p }) => p);
  return Math.min(
    ...walk(a).map(({ p }) => Math.min(...other.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))),
  );
}

/** The longest way along the cord between two places that hold it: a holder, an end or the desk's top. */
export function longest(pts: readonly V3[], holds: readonly Solid[], r: number): number {
  const all = walk(pts),
    end = all.at(-1)?.s ?? 0,
    held = [
      0,
      ...all.filter(({ p }) => holds.some((h) => within(p, h)) || Math.abs(p[1] + DESK_Y - r) < 60).map(({ s }) => s),
      end,
    ];
  return Math.max(...held.slice(1).map((s, i) => s - (held[i] ?? 0)));
}

/** The holders that stand on nothing: off the wall and not under the desk's top. */
export const adrift = (holds: readonly Solid[]): Solid[] =>
  holds.filter((s) => s.min[2] !== 0 && s.max[1] !== -(DESK_Y + DESK_TOP));

/** The holders with no cord in them. */
export const empty = ({ pts, holds }: runs.HeldRun): Solid[] =>
  holds.filter((s) => !walk(pts).some(({ p }) => within(p, s)));
