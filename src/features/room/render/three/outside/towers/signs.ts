// A building's signs, each a made-up brand's print (`signbrands.ts`) on a board (`signboard.ts`): where a building hangs its few. As in a
// large city of brick and stone, most buildings have none: the billboards crowd at a few bright crossings (`signhub.ts`) and stand here and
// there on an avenue's corner or a roof's edge; a firm's name is high on a few towers; the homes' blocks stay bare.
import { GRID, rng, STYLES, topOf } from '../plan';
import { footOf, headOf, Kind, sized } from './basics';
import type { Mass } from './mass';
import { PARAPET } from './roof';
import { board, NORTH, SOUTH, WEST } from './signboard';
import type * as boards from './signboard';
import { BRANDS } from './signbrands';
import { buzz, crownBand, lineOr, onGrid, wallBoard } from './signhub';
import { neonSigns } from './signneon';
import type { Building, Tier } from './types';

type Signing = boards.Signing;

/** How far from the window (m) a low block has a sign, a tower its firm's name; how high a tower is that has one. */
const SIGN_FAR = 1500,
  SIGN_TOWER = 4200,
  NAMED = 72;
/** Nearer the window than this (m) the signs are few, and dark boards with letters of light: a bright field there is larger and louder than the skyline it stands before. */
const NEAR = 280;
/** The lights of a firm's name high on a tower: white (the most), a green-blue, a warm white. */
const NAME_LIGHTS = [0xff_ff_ff, 0xff_ff_ff, 0xe6_f2_ff, 0x62_ff_e2, 0x62_ff_e2, 0xff_dc_a8] as const;

/** A firm's name in letters of light high on a tower's top tier, under its parapet: on its south wall and its west one, the two the window sees. */
function towerSign({ m, b, r, brand }: Signing): void {
  const t = headOf(b),
    id = brand(),
    ink = NAME_LIGHTS[Math.floor(r() * NAME_LIGHTS.length)] ?? 0xff_ff_ff,
    field = 0x0a_0c_10,
    y1 = t.y1 - 1.2;
  for (const west of [false, true]) {
    const len = west ? t.z1 - t.z0 : t.x1 - t.x0,
      w = Math.min(len * 0.7, 56),
      mid = (west ? t.z0 : t.x0) + len / 2;
    if (w < 9) {
      continue;
    }
    board(m, {
      rect: west
        ? { x0: t.x0 - 0.35, x1: t.x0 - 0.05, z0: mid - w / 2, z1: mid + w / 2 }
        : { x0: mid - w / 2, x1: mid + w / 2, z0: t.z1 + 0.05, z1: t.z1 + 0.35 },
      y: [y1 - w / 4, y1],
      brand: id,
      lit: false,
      faces: [west ? WEST : SOUTH],
      field,
      ink,
      on: west ? { fixed: 'x', at: t.x0, out: -1 } : { fixed: 'z', at: t.z1, out: 1 },
    });
  }
}

/** A blade: a tall narrow sign out from a wall over an avenue, on its brackets, its brand's letters one over the other on both its faces. */
function avenueSigns({ m, t, r, q, share, y0, near: quiet, brand, tall }: Signing): void {
  for (const [on, x, out] of [
    [onGrid(t.x1 - GRID.av0 + GRID.avenue / 2, GRID.px), t.x1, 1],
    [onGrid(t.x0 - GRID.av0 - GRID.avenue / 2, GRID.px), t.x0, -1],
  ] as const) {
    if (!on || r() > 0.5 * share) {
      continue;
    }
    const w = (2.2 + r() * 1.2) * 1.3,
      h = tall(w),
      z = t.z0 + 2 + r() * (t.z1 - t.z0 - 4),
      near = x + out * 0.2,
      far = near + out * w;
    if (h < w * 2) {
      continue;
    }
    // (of the lit ones, a part are tubes of neon: a town's blades are not all boxes)
    const lit = r() < 0.7 && !quiet && q() < 0.6;
    board(m, {
      rect: { x0: Math.min(near, far), x1: Math.max(near, far), z0: z - 0.14, z1: z + 0.14 },
      y: [y0, y0 + h],
      brand: brand(),
      lit,
      ...lineOr(q, lit, 0.55),
      faces: [SOUTH, NORTH],
      on: { fixed: 'x', at: x, out },
    });
    m.set(0x26_28_2b, Kind.Plain);
    for (const y of [y0 + 0.4, y0 + h - 0.6]) {
      m.box({ x0: Math.min(x, near), x1: Math.max(x, near), z0: z - 0.05, z1: z + 0.05 }, [y, y + 0.14], { top: true });
    }
  }
}

/** A tall sign flat on a south wall over a street, its brand's letters one over the other. */
function wallSign({ m, t, r, q, y0, near, brand, tall }: Signing): void {
  const w = (2.2 + r() * 1.2) * 1.3,
    h = tall(w),
    x = t.x0 + w + r() * (t.x1 - t.x0 - 2 * w);
  if (h < w * 2) {
    return;
  }
  const lit = r() < 0.7 && !near;
  board(m, {
    rect: { x0: x - w / 2, x1: x + w / 2, z0: t.z1 + 0.06, z1: t.z1 + 0.34 },
    y: [y0, y0 + h],
    brand: brand(),
    lit,
    ...lineOr(q, lit),
    faces: [SOUTH],
    on: { fixed: 'z', at: t.z1, out: 1 },
  });
}

/** A billboard on legs on the roof's south edge. */
function roofSign({ m, t, r, q, near, brand }: Signing): void {
  const width = t.x1 - t.x0,
    w = Math.min(width - 3, (8 + r() * 10) * (near ? 0.6 : 1) * 1.4),
    h = Math.max(2.4, w / (r() < 0.6 ? 2 : 3.6)),
    x = t.x0 + 1.5 + w / 2 + r() * (width - 3 - w);
  const z = t.z1 - 1,
    foot = t.y1,
    up = foot + PARAPET + 0.5;
  m.set(0x30_33_36, Kind.Plain);
  for (let k = 0, n = Math.max(2, Math.round(w / 3.5)); k < n; k++) {
    const lx = x - w / 2 + 0.3 + ((w - 0.6) * k) / (n - 1);
    m.box(sized([lx, z - 0.12], [0.12, 0.12]), [foot, up + h - 0.2]);
    m.box(sized([lx, z - 1.1], [0.1, 0.1]), [foot, up + h * 0.4]);
  }
  const lit = r() < 0.85 && !near && q() < 0.55;
  board(m, {
    rect: { x0: x - w / 2, x1: x + w / 2, z0: z - 0.06, z1: z + 0.16 },
    y: [up, up + h],
    brand: brand(),
    lit,
    ...lineOr(q, lit, 0.6),
    faces: [SOUTH],
  });
}

/**
 * A building in a bright place, more the nearer its middle: on a low building of offices or shops, now and then a band of print round its
 * roof's edge; a billboard on one of the walls the window sees (a block of homes: seldom, and no band).
 */
function hubSigns(s: Signing, k: number, homes: boolean): void {
  const { b, t, r } = s;
  if (!homes && topOf(b) < 70 && t.x1 - t.x0 > 14 && r() < 0.4 * k) {
    crownBand(s);
    return;
  }
  if (r() < (homes ? 0.3 : 0.85) * k) {
    wallBoard(s, t, r() < 0.5);
  }
}

/** Whether a tier's west wall or its east one is on an avenue. */
const onAvenue = (t: Tier): boolean =>
  onGrid(t.x0 - GRID.av0 - GRID.avenue / 2, GRID.px) || onGrid(t.x1 - GRID.av0 + GRID.avenue / 2, GRID.px);

/** A building's brand, by its place in its block (its lot along the block, its row): no two buildings of a block share one, and the blocks next to it have theirs in other places. */
function brandOf(t: Tier): number {
  const i = Math.floor((t.x0 - GRID.av0 - GRID.avenue / 2) / GRID.px + 1e-6),
    j = Math.floor((-t.z1 - GRID.street) / GRID.pz + 1e-6),
    lot = Math.floor((t.x0 - GRID.av0 - GRID.avenue / 2 - i * GRID.px) / 12),
    row = onGrid(-t.z1 - GRID.street, GRID.pz) ? 0 : 10,
    n = BRANDS.length;
  return (((lot + row + 5 * i + 9 * j) % n) + n) % n;
}

/** The signs of a building of offices or shops out of the bright places: a blade over an avenue, a tall sign on a south wall, a billboard on an avenue's corner or on the roof's edge. Few have any. */
function streetSigns(s: Signing): void {
  const { b, t, r, share } = s,
    south = onGrid(-t.z1 - GRID.street, GRID.pz),
    west = onGrid(t.x0 - GRID.av0 - GRID.avenue / 2, GRID.px);
  avenueSigns(s);
  if (south && b.tiers.length === 1 && r() < 0.14 * share) {
    wallSign(s);
  }
  if (south && west && r() < 0.3 * share) {
    wallBoard(s, t, r() < 0.5);
  }
  // (a town of narrow lots has many roofs: a board on few of them, or the roofs read as a fairground)
  if (south && b.tiers.length === 1 && t.y1 < 45 && t.x1 - t.x0 > 12 && r() < 0.07 * share) {
    roofSign(s);
  }
}

/**
 * A building's signs, on the walls the window sees (south and west), nearest the most: a tower's firm's name high on it; in a bright place
 * its billboards (`signhub.ts`); else, on a building of offices or shops, a blade over an avenue, a tall sign on a south wall, a billboard
 * on an avenue's corner or the roof's edge. Quiet: most have none, and a block of homes none at all. Its own generator: the others' draws
 * stay as they were.
 */
export function signs(m: Mass, b: Building, away: number): void {
  const t = footOf(b),
    r = rng(b.seed ^ 0x51_a6),
    hub = buzz((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2),
    bright = hub > 0.3,
    near = away < NEAR,
    y0 = STYLES[b.style].storey + 0.6,
    homes = b.style === 'tile' || (b.style === 'band' && topOf(b) < 60),
    id = brandOf(t),
    far = away < 700 ? 1 : 0.5,
    calm = near ? 0.35 : far;
  const s: Signing = {
    m,
    b,
    t,
    r,
    q: rng(b.seed ^ 0x7e_15),
    share: bright ? 1.6 : calm,
    y0,
    near,
    brand: () => id,
    tall: (w) => Math.min(t.y1 - y0 - 0.8, w * (3 + Math.floor(r() * 3))),
  };
  if (away < SIGN_TOWER && topOf(b) >= NAMED && b.style !== 'tile' && r() < (topOf(b) > 110 ? 0.5 : 0.3) + 0.4 * hub) {
    towerSign(s);
  }
  // (on an avenue the homes have shops and offices under them: a bright place's avenue fronts carry signs whatever is over them)
  const plain = homes && !(onAvenue(t) && !near);
  neonSigns(s, { hub, plain: plain || away > SIGN_FAR, away });
  // (a far block keeps its boards too, as High's: `lightsOnly` drops only their brackets and legs, under a pixel that far)
  if (away > SIGN_FAR || t.y1 < 9) {
    return;
  }
  if (bright) {
    hubSigns(s, hub, plain);
  }
  if (!plain || (onAvenue(t) && r() < 0.25)) {
    streetSigns(s);
  }
}
