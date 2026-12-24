// The town's bright places (`signs.ts`): a few crossings where the billboards crowd, as a large city has one or two, and the large boards
// that stand there: a band of print round a roof's edge, a billboard flat on a wall. Away from them a billboard is rare.
import { headOf } from './basics';
import { PARAPET } from './roof';
import { board, SOUTH, WEST } from './signboard';
import type * as boards from './signboard';
import type { Tier } from './types';

type Signing = boards.Signing;

/**
 * The bright places: each one's middle (a crossing the window sees) and its spread (m). The nearest is 460 m off, in the window's middle
 * over the desk: nearer, its boards fill the foot of the window and their letters are larger than the room's own things.
 */
const HUBS = [
  [264, -348, 125],
  [414, -600, 170],
  [960, -800, 220],
] as const;

/** How much of a bright place a point is in (0: none, 1: its middle). */
export function buzz(x: number, z: number): number {
  let v = 0;
  for (const [hx, hz, r] of HUBS) {
    v = Math.max(v, Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (r * r)));
  }
  return v;
}

/** A billboard's shapes (its width over its height): a long board, billboards, a tall one. */
const SHAPES = [3.6, 2, 2, 1.7, 0.5] as const;

/**
 * A band of print round the roof's edge, on the two walls the window sees (south and west): an LED wall as high as a storey or two, flush
 * with the walls under it, which take its light.
 */
export function crownBand({ m, b, brand }: Signing): void {
  const t = headOf(b),
    id = brand(),
    high = Math.min(8, Math.max(3.6, Math.min(t.x1 - t.x0, t.z1 - t.z0) * 0.24)),
    y0 = t.y1 + PARAPET - 0.3,
    y = [y0, y0 + high] as const;
  board(m, {
    rect: { x0: t.x0 - 0.15, x1: t.x1 + 0.15, z0: t.z1 - 0.25, z1: t.z1 + 0.15 },
    y,
    brand: id,
    lit: true,
    faces: [SOUTH],
    on: { fixed: 'z', at: t.z1, out: 1, cap: y0, gain: 1.4 },
  });
  board(m, {
    rect: { x0: t.x0 - 0.15, x1: t.x0 + 0.25, z0: t.z0 - 0.15, z1: t.z1 - 0.25 },
    y,
    brand: id,
    lit: true,
    faces: [WEST],
    on: { fixed: 'x', at: t.x0, out: -1, cap: y0, gain: 1.4 },
  });
}

/** A billboard flat on a tier's south wall, or on its west one, high on it. */
export function wallBoard({ m, r, y0, near, brand }: Signing, t: Tier, west: boolean): void {
  // (on a tall shaft it stays in the lowest storeys, where the street reads it)
  const len = west ? t.z1 - t.z0 : t.x1 - t.x0,
    roof = Math.min(t.y1, Math.max(y0, t.y0) + 44),
    high = roof - Math.max(y0, t.y0) - 1.5,
    shape = SHAPES[Math.floor(r() * SHAPES.length)] ?? 2,
    w = Math.min(len - 2, high * 0.8 * shape, ((shape < 1 ? 4 : 8) + r() * (shape < 1 ? 3 : 10)) * (near ? 0.6 : 1)),
    h = w / shape,
    u = 1 + w / 2 + r() * (len - 2 - w),
    top = roof - 1.2 - r() * 0.4 * (high - h),
    id = brand(),
    lit = r() < 0.85 && !near;
  if (w < (shape < 1 ? 2.4 : 4.8)) {
    return;
  }
  board(m, {
    rect: west
      ? { x0: t.x0 - 0.3, x1: t.x0 - 0.05, z0: t.z0 + u - w / 2, z1: t.z0 + u + w / 2 }
      : { x0: t.x0 + u - w / 2, x1: t.x0 + u + w / 2, z0: t.z1 + 0.05, z1: t.z1 + 0.3 },
    y: [top - h, top],
    brand: id,
    lit,
    faces: [west ? WEST : SOUTH],
    on: west ? { fixed: 'x', at: t.x0, out: -1, gain: 1.1 } : { fixed: 'z', at: t.z1, out: 1, gain: 1.1 },
  });
}
