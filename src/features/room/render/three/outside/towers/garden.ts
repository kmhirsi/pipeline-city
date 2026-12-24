// A roof garden (`crown.ts` calls it for a building near the window): on some roofs and podiums of the buildings of stone, brick and
// concrete, planters of clipped hedge along the parapets, a small tree in a tub on a corner or two and, on most, a mat of low plants
// the roof's plant stands in; on a roof too narrow for plant (`roof.ts` leaves it bare) a terrace: a lawn, a timber deck and shrubs in
// tubs. The planters and the tubs stand in the strip the roof's plant keeps free, by the parapet, so the two never meet. Its own stream:
// a garden moves nothing else.
import { IcosahedronGeometry } from 'three';
import { FLOOR_UP, rng } from '../plan';
import { inset, Kind, sized, wallsOf } from './basics';
import type { Mass } from './mass';
import { midOf } from './roofing';
import type { Building, Rect, Tier, V3 } from './types';

/** How far from the window a roof has its garden (m), and the highest roof that has one (m): the window looks down on it. */
const GARDENS = 420,
  ROOF_MAX = FLOOR_UP - 4;
/** The tops that leave the strip by the parapet free: a garden goes round them. Any other top has none. */
const ROUND: ReadonlySet<Building['crown']> = new Set(['none', 'tank', 'penthouse', 'blocks', 'cap', 'stepped']);
/** The share of each style's buildings that garden their roofs: few, an old city's roofs are tar and silver paint. */
const SHARES: Record<Building['style'], number> = { glass: 0, grid: 0.07, tile: 0.13, band: 0.14 };
/** A planter: how far in from the roof's edge it starts (past the parapet), its width and its height (m); and the corner it leaves clear. */
const EDGE = 0.36,
  WIDE = 0.8,
  HIGH = 0.5,
  CLEAR = 1.9;
/** The planters' paints (timber, weathered steel, concrete, dark metal), the hedges' and the trees' greens, a trunk, a lawn, a deck and the mats of a green roof. */
const BOXES = [0x8a_6b_4a, 0x6f_45_30, 0xa8_a6_9f, 0x3f_42_45] as const,
  GREENS = [0x36_52_2c, 0x41_5d_32, 0x2f_48_28, 0x4a_62_35] as const,
  TREES = [0x29_3d_25, 0x30_45_28, 0x25_38_23] as const,
  TRUNK = 0x4a_3c_30,
  LAWN = 0x55_68_40,
  DECK = 0x8f_74_55,
  MATS = [0x5e_6a_47, 0x55_64_43, 0x6a_6e_4b] as const;

/** A lump of leaves about r in radius: a ball (`fine`: of eighty faces, else twenty) with a bumpy skin, a little flat, shaded as a ball. */
function lump(r: number, fine: boolean): IcosahedronGeometry {
  const g = new IcosahedronGeometry(1, fine ? 1 : 0),
    p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = r * (1 + 0.17 * Math.sin(x * 7 + 3) * Math.cos(z * 5 + y * 11));
    n.setXYZ(i, x, y, z);
    p.setXYZ(i, x * k, y * k * 0.82, z * k);
  }
  return g;
}
/** The lumps' radii (m): a shrub, a tree's side lump, a tree's crown; and the crown seen from near (`NEAR` metres). */
const RADII = [0.6, 0.95, 1.4] as const,
  LUMPS = RADII.map((r) => lump(r, false)),
  CROWN = lump(RADII[2], true),
  NEAR = 200;

/** A garden being made: the mass, its roof's height, its stream, its planters' paint, and whether the window is near. */
interface Garden {
  m: Mass;
  y: number;
  own: () => number;
  box: number;
  near: boolean;
}
type Wall = readonly [V3, V3, V3];
type Pair = readonly [number, number];

/** The rect along a wall from s[0] to s[1] metres from its start, between `near` and `far` in from it. */
function along([a, b, n]: Wall, s: Pair, [near, far]: Pair): Rect {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]),
    dx = (b[0] - a[0]) / len,
    dz = (b[2] - a[2]) / len,
    xs = [a[0] + dx * s[0] - n[0] * near, a[0] + dx * s[1] - n[0] * far],
    zs = [a[2] + dz * s[0] - n[2] * near, a[2] + dz * s[1] - n[2] * far];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

const green = (own: () => number): number => GREENS[Math.floor(own() * GREENS.length)] ?? GREENS[0];
const inside = (r: Rect, [x, z]: Pair): boolean => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

/** Planters of clipped hedge along a wall, clear of its corners: one run, or a few with a way through between them. */
function hedges({ m, y, own, box }: Garden, wall: Wall): void {
  const run = Math.hypot(wall[1][0] - wall[0][0], wall[1][2] - wall[0][2]) - 2 * CLEAR,
    n = 1 + Math.floor(run / 11),
    each = run / n;
  if (run < 3) {
    return;
  }
  for (let i = 0; i < n; i++) {
    const s: Pair = [CLEAR + each * i + (i > 0 ? 0.6 : 0), CLEAR + each * (i + 1) - (i < n - 1 ? 0.6 : 0)],
      high = 0.45 + own() * 0.65,
      leaves = green(own);
    if (own() < 0.82) {
      m.set(box, Kind.Plain).box(along(wall, s, [EDGE, EDGE + WIDE]), [y, y + HIGH], { top: true });
      m.set(leaves, Kind.Plain).box(
        along(wall, [s[0] + 0.07, s[1] - 0.07], [EDGE + 0.07, EDGE + WIDE - 0.07]),
        [y + HIGH, y + HIGH + high],
        { top: true },
      );
    }
  }
}

/** A tub at (x, z) with a shrub in it, or (`tall`) a small tree: its trunk, its crown and a lump on the crown's side (near, two). */
function tub({ m, y, own, box, near }: Garden, [x, z]: Pair, tall: boolean): void {
  const trunk = tall ? 0.7 + own() * 0.7 : 0,
    leaves = green(own),
    dark = TREES[Math.floor(own() * TREES.length)] ?? TREES[0],
    turn = own() * Math.PI * 2,
    top = y + HIGH + trunk,
    [shrub, side, crown] = LUMPS;
  m.set(box, Kind.Plain).box(sized([x, z], [1.1, 1.1]), [y, y + HIGH], { top: true });
  if (!tall && shrub) {
    m.set(leaves, Kind.Plain).shape(shrub, [x, top + RADII[0] * 0.55, z]);
    return;
  }
  m.set(TRUNK, Kind.Plain).box(sized([x, z], [0.18, 0.18]), [y + HIGH, top + 0.5]);
  if (crown && side) {
    m.set(dark, Kind.Plain).shape(near ? CROWN : crown, [x, top + RADII[2] * 0.7, z]);
    // (lower lumps on its sides break the ball)
    m.shape(side, [x + Math.cos(turn) * 0.9, top + RADII[2] * 0.42, z + Math.sin(turn) * 0.9]);
  }
  if (near && side) {
    m.shape(side, [x + Math.cos(turn + 2.5) * 0.8, top + RADII[2] * 0.62, z + Math.sin(turn + 2.5) * 0.8]);
  }
}

/** A green roof: a mat of low plants over a part of the roof r (all of it, on some), the roof's plant standing in it. */
function mat({ m, y, own }: Garden, r: Rect): void {
  const inner = inset(r, EDGE + WIDE + 0.25),
    part = Math.min(1, 0.45 + own() * 0.8),
    far = own() < 0.5,
    paint = MATS[Math.floor(own() * MATS.length)] ?? MATS[0],
    w = (inner.x1 - inner.x0) * part,
    d = (inner.z1 - inner.z0) * part,
    xs = far ? { x0: inner.x1 - w } : { x1: inner.x0 + w },
    zs = far ? { z0: inner.z1 - d } : { z1: inner.z0 + d },
    wide = inner.x1 - inner.x0 >= inner.z1 - inner.z0;
  if (inner.x1 - inner.x0 > 3 && inner.z1 - inner.z0 > 3) {
    m.set(paint, Kind.Plain).top({ ...inner, ...(wide ? xs : zs) }, y + 0.12);
  }
}

/** A terrace on a roof with no plant: a lawn along one part, a timber deck along the rest, shrubs and a tree in tubs on the deck. */
function terrace(g: Garden, r: Rect): void {
  const { m, y, own } = g,
    inner = inset(r, 1.35),
    wide = inner.x1 - inner.x0 >= inner.z1 - inner.z0,
    cut = 0.35 + own() * 0.3,
    x = inner.x0 + (inner.x1 - inner.x0) * cut,
    z = inner.z0 + (inner.z1 - inner.z0) * cut,
    flip = own() < 0.5,
    parts: readonly [Rect, Rect] = wide
      ? [
          { ...inner, x1: x },
          { ...inner, x0: x },
        ]
      : [
          { ...inner, z1: z },
          { ...inner, z0: z },
        ],
    [lawn, deck] = flip ? [parts[1], parts[0]] : parts,
    tubs = 1 + Math.floor(own() * 2.5);
  if (inner.x1 - inner.x0 < 2.4 || inner.z1 - inner.z0 < 2.4) {
    return;
  }
  m.set(LAWN, Kind.Plain).top(lawn, y + 0.08);
  m.set(DECK, Kind.Plain).top(deck, y + 0.05);
  for (let i = 0; i < tubs; i++) {
    const at = inset(deck, 0.5),
      [mx, mz] = midOf(at);
    tub(g, [mx + (own() - 0.5) * (at.x1 - at.x0), mz + (own() - 0.5) * (at.z1 - at.z0)], i === 0 && own() < 0.5);
  }
}

/** One roof's garden: hedges along some of the walls the tier above leaves free, a tree on some corners; a terrace where the roof has no plant. */
function roofGarden(g: Garden, [t, next]: readonly [Tier, Tier | undefined], open: boolean): void {
  const free: Rect = next ? { ...t, z0: next.z1 + 1 } : t,
    w = free.x1 - free.x0,
    d = free.z1 - free.z0,
    over = next ? wallsOf(next) : [];
  for (const [i, wall] of wallsOf(t).entries()) {
    const [a, , n] = wall,
      [b] = over[i] ?? [a],
      // (how far the tier above stands back from this wall: a planter needs the room)
      gap = next ? n[0] * (a[0] - b[0]) + n[2] * (a[2] - b[2]) : Infinity,
      hedge = g.own() < 0.6,
      tree = g.own() < 0.42,
      at = along(wall, [0.85, 0.85], [0.85, 0.85]);
    if (gap > 2.2 && hedge) {
      hedges(g, wall);
    }
    if (gap > 2.2 && tree && !(next && inside(inset(next, -0.7), [at.x0, at.z0]))) {
      tub(g, [at.x0, at.z0], true);
    }
  }
  // (`roof.ts` fills a roof ten metres wide and deep at least; a smaller one is a terrace, if no top stands on it)
  if (open && (d <= 10 || w < 10) && Math.min(w, d) > 4.5) {
    terrace(g, free);
  } else if (g.own() < 0.7) {
    mat(g, free);
  }
}

/** A building's roof gardens: on some buildings, on each roof the window looks down on. A roof under a top that fills it has none. */
export function garden(m: Mass, b: Building, away: number): void {
  const own = rng(b.seed ^ 0x9a_4d),
    pick = own(),
    box = BOXES[Math.floor(own() * BOXES.length)] ?? BOXES[0];
  if (away >= GARDENS || pick >= SHARES[b.style]) {
    return;
  }
  for (const [i, t] of b.tiers.entries()) {
    const next = b.tiers[i + 1];
    if ((next !== undefined || ROUND.has(b.crown)) && t.y1 < ROOF_MAX) {
      roofGarden({ m, y: t.y1, own, box, near: away < NEAR }, [t, next], next !== undefined || b.crown === 'none');
    }
  }
}
