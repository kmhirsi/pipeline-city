// The neon night's own signs (`signs.ts` hangs them after the others, from the second stream): an LED wall with a slow picture on a few
// towers' faces, a tall blade on a building's corner, and the shops' small signs over their fronts along a street or an avenue.
import { GRID, topOf } from '../plan';
import { Kind } from './basics';
import { board, SOUTH, WEST } from './signboard';
import type * as boards from './signboard';
import { BRANDS } from './signbrands';
import { lineOr, onGrid } from './signhub';
import type { Tier } from './types';

type Signing = boards.Signing;

/** A box's east wall, in `wallsOf`'s order: a blade's other face. */
const EAST = 1;
/** How far from the window (m) a tower has an LED wall, a shop its sign; how high a tower is that has a wall. */
const WALL_FAR = 2600,
  SHOP_FAR = 540,
  WALL_TOWER = 58;

/**
 * An LED wall flat on a tower's face, on its tallest tier's south wall or its west one: a screen some storeys high with its brand's
 * print on a slow picture (`shaderSign.ts`). Under half the wall's height: a screen is part of a tower, not its face.
 */
function videoWall({ m, b, q, brand }: Signing): void {
  let [t] = b.tiers;
  for (const u of b.tiers) {
    if (t && u.y1 - u.y0 > t.y1 - t.y0) {
      t = u;
    }
  }
  if (!t) {
    return;
  }
  const west = q() < 0.5,
    len = west ? t.z1 - t.z0 : t.x1 - t.x0,
    tall = t.y1 - t.y0,
    w = Math.min(len - 4, (10 + q() * 10) * 1.4),
    h = Math.min(tall * 0.5, w * (1.15 + q() * 0.6)),
    mid = (west ? t.z0 : t.x0) + len / 2 + (q() - 0.5) * (len - 4 - w),
    top = t.y1 - 3 - q() * (tall - h - 6) * 0.5;
  if (w < 8 || h < 8) {
    return;
  }
  board(m, {
    rect: west
      ? { x0: t.x0 - 0.4, x1: t.x0 - 0.05, z0: mid - w / 2, z1: mid + w / 2 }
      : { x0: mid - w / 2, x1: mid + w / 2, z0: t.z1 + 0.05, z1: t.z1 + 0.4 },
    y: [top - h, top],
    brand: brand(),
    lit: true,
    make: 'wall',
    faces: [west ? WEST : SOUTH],
    on: west ? { fixed: 'x', at: t.x0, out: -1, gain: 0.9 } : { fixed: 'z', at: t.z1, out: 1, gain: 0.9 },
  });
}

/** A tall blade on a building's south-west corner, out over the street on two brackets: its brand's letters one over the other, on the two faces the avenue sees. */
function cornerBlade({ m, t, q, y0, near, brand }: Signing): void {
  const w = (1.5 + q() * 0.9) * 1.3,
    h = Math.min(t.y1 - y0 - 1.6, w * (4.5 + q() * 3)),
    lit = q() < 0.45 && !near,
    x = t.x0 + 0.5,
    z = t.z1 + 0.25,
    foot = y0 + 0.6;
  if (h < w * 3) {
    return;
  }
  board(m, {
    rect: { x0: x - 0.14, x1: x + 0.14, z0: z, z1: z + w },
    y: [foot, foot + h],
    brand: brand(),
    lit,
    ...lineOr(q, lit, 0.55),
    faces: [WEST, EAST],
    on: { fixed: 'z', at: t.z1, out: 1 },
  });
  m.set(0x26_28_2b, Kind.Plain);
  for (const y of [foot + 0.4, foot + h - 0.6]) {
    m.box({ x0: x - 0.05, x1: x + 0.05, z0: t.z1, z1: z }, [y, y + 0.14], { top: true });
  }
}

/** The shops' signs along a wall, over their fronts: a low long board a shop (not every shop), each its own brand: a small backlit box, a tube of neon, or letters of light. */
function shopSigns({ m, t, q, y0, near, brand }: Signing, west: boolean): void {
  const len = west ? t.z1 - t.z0 : t.x1 - t.x0,
    n = Math.max(1, Math.round(len / (6.5 + q() * 3))),
    bay = len / n,
    // (High's board is a fascia 1.5 m high: one of .85 m was a line of light from the room, its print lost)
    up = 0.65;
  for (let k = 0; k < n; k++) {
    // (under half the shops: each board is in Low's triangles too, `towers.test.ts` holds Low's share of High's)
    const none = q() > 0.4,
      w = Math.min(bay * (0.55 + q() * 0.3 + up * 0.2), 7.5 + up * 2),
      lit = q() < (near ? 0.3 : 0.5),
      u = (k + 0.5) * bay;
    if (none || w < 2.6) {
      continue;
    }
    board(m, {
      rect: west
        ? { x0: t.x0 - 0.24, x1: t.x0 - 0.04, z0: t.z0 + u - w / 2, z1: t.z0 + u + w / 2 }
        : { x0: t.x0 + u - w / 2, x1: t.x0 + u + w / 2, z0: t.z1 + 0.04, z1: t.z1 + 0.24 },
      y: [y0 - 0.8, y0 + 0.05 + up],
      brand: (brand() + 3 + 7 * k) % BRANDS.length,
      lit,
      ...lineOr(q, lit, 0.5),
      faces: [west ? WEST : SOUTH],
      on: west ? { fixed: 'x', at: t.x0, out: -1, gain: 0.6 } : { fixed: 'z', at: t.z1, out: 1, gain: 0.6 },
    });
  }
}

/** Whether a tier's south wall is on a street, its west one on an avenue. */
const fronts = (t: Tier): readonly [south: boolean, west: boolean] => [
  onGrid(-t.z1 - GRID.street, GRID.pz),
  onGrid(t.x0 - GRID.av0 - GRID.avenue / 2, GRID.px),
];

/**
 * A building's signs of the neon night. `hub`: how much of a bright place it is in; `plain`: a block of homes off the avenues, which has
 * none but a tower's wall; `away`: from the window (m). Few: a wall on a tower in a bright place and on one in a dozen elsewhere, a blade
 * on some corners, and the shops' signs near the window, where the streets show.
 */
export function neonSigns(s: Signing, { hub, plain, away }: { hub: number; plain: boolean; away: number }): void {
  const { b, t, q, y0 } = s,
    [south, west] = fronts(t);
  if (away < WALL_FAR && topOf(b) >= WALL_TOWER && b.style !== 'tile' && q() < 0.08 + 0.8 * hub) {
    videoWall(s);
  }
  if (plain || t.y1 < 9) {
    return;
  }
  if (south && t.y1 - y0 > 11 && q() < (hub > 0.3 ? 0.4 : 0.13)) {
    cornerBlade(s);
  }
  if (away < SHOP_FAR && south) {
    shopSigns(s, false);
  }
  if (away < SHOP_FAR && west) {
    shopSigns(s, true);
  }
}
