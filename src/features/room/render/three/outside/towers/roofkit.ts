// High's far roofs (`building.ts` calls it after the top): past the roofs' own plant (`roof.ts`, `CLUTTER`) a flat top was a bare slab under
// its one piece, and by day the mid town's roof line was a row of rulers. So a far flat roof of some height gets a small kit: a stair's
// bulkhead on a roof with no top of its own, a raised screen wall along a part of its parapet, plant boxes under their fan stacks, a row
// of small units, on few a slim aerial, on few of the lower ones a green mat. Plain boxes in the ring's one mesh: ten triangles each, no
// draw. Its own stream: the kit moves nothing else.
import { FLOOR_UP, rng } from '../plan';
import { headOf, inset, Kind, sized } from './basics';
import { crown } from './crown';
import { rod, toward, unlit } from './crowning';
import { leds } from './leds';
import type { Mass } from './mass';
import { CLUTTER, PARAPET } from './roof';
import { signs } from './signs';
import type { Building, Rect } from './types';

/** How far from the window a roof has its kit (m: from where the roofs' own plant ends), the least height of a roof that has one (m), and how far a box has its fan stack (m). */
const KIT_TO = 2400,
  KIT_OVER = 40,
  FINE = 1700;
/** A tower over `TOWER` (m) has its kit out to `KIT_FAR` (m). */
const TOWER = 90,
  KIT_FAR = 3600;
/** The tops that leave a flat roof round them. A shaped head, a screen or a last stage has none to fill. */
const FLAT: ReadonlySet<Building['crown']> = new Set(['none', 'flat', 'penthouse', 'blocks', 'tank']);
/** A roof under this height (m) shows its floor to the window: a green mat is seen. */
const SEEN_UNDER = FLOOR_UP - 6;
/** The casings' paints (pale aluminium, galvanized steel, a dark anodized one, a cream) and a fan stack's dark. */
const CASINGS = [0xb4_b8_ba, 0x8f_94_98, 0x4e_53_58, 0xbd_b6_a4] as const,
  STACK = 0x2c_2f_32,
  MATS = [0x5e_6a_47, 0x55_64_43, 0x6a_6e_4b] as const;

/** A kit being made: the mass, its building, the roof's floor inside the parapet, its height, the kit's stream, and what stands there. */
interface Kit {
  m: Mass;
  b: Building;
  r: Rect;
  y: number;
  /** How much higher its pieces are: a roof over the window's eye shows only what stands well over its parapet. */
  up: number;
  own: () => number;
  used: Rect[];
}

/** The middle of a piece `size` wide that stands half a metre inside the low edge of `[lo, hi]` (`low`) or the high one. */
const byEdge = (low: boolean, [lo, hi]: readonly [number, number], size: number): number =>
  low ? lo + 0.5 + size / 2 : hi - 0.5 - size / 2;

/** The screen wall's place: along the south parapet (side 0), the west one (1) or the east one. */
function wallAt(side: number, r: Rect, [from, len]: readonly [number, number]): Rect {
  if (side === 0) {
    return { x0: from, x1: from + len, z0: r.z0, z1: r.z0 + 0.35 };
  }
  return side === 1
    ? { x0: r.x0, x1: r.x0 + 0.35, z0: from, z1: from + len }
    : { x0: r.x1 - 0.35, x1: r.x1, z0: from, z1: from + len };
}

/** A free place w by d by the roof's edge (the roof's middle is its top's own piece's), or none after a few tries. */
function edgePlace({ r, own, used, up }: Kit, [w, d]: readonly [number, number]): Rect | null {
  const rw = r.x1 - r.x0,
    rd = r.z1 - r.z0;
  if (w > rw - 1 || d > rd - 1) {
    return null;
  }
  for (let i = 0; i < 5; i++) {
    const along = own(),
      // (side 0, 1: by the south or the north parapet, anywhere along it; 2, 3: by the west or the east one. On a roof over the eye: by
      // the south or the west one, the two the window sees over)
      side = up > 1 ? Math.floor(own() * 2) * 2 : Math.floor(own() * 4),
      x = side < 2 ? r.x0 + 0.5 + w / 2 + along * (rw - 1 - w) : byEdge(side === 2, [r.x0, r.x1], w),
      z = side >= 2 ? r.z0 + 0.5 + d / 2 + along * (rd - 1 - d) : byEdge(side !== 0, [r.z0, r.z1], d),
      q = sized([x, z], [w, d]);
    if (used.every((u) => q.x1 + 0.5 < u.x0 || q.x0 - 0.5 > u.x1 || q.z1 + 0.5 < u.z0 || q.z0 - 0.5 > u.z1)) {
      used.push(q);
      return q;
    }
  }
  return null;
}

/** The stair's bulkhead on a roof with no top of its own: a box in the wall's own make under a dark cap. */
function bulkhead(k: Kit): void {
  const { m, b, y, own } = k,
    at = edgePlace(k, [3.2 + own() * 1.6, 4 + own() * 2]),
    high = 2.7 + own() * 0.8;
  if (!at) {
    return;
  }
  m.set(toward(b, 0x8f_8a_82, 0.25), Kind.Plain).box(at, [y, y + high]);
  m.set(STACK, Kind.Plain).box(inset(at, -0.12), [y + high, y + high + 0.16], { top: true });
}

/** A screen wall along a part of one parapet, a storey high: the roof line steps. Toward the back or a side, where it stands against the sky. */
function upstand({ m, b, r, y, up, own }: Kit): void {
  const side = Math.floor(own() * 3),
    share = 0.35 + own() * 0.4,
    at = own(),
    high = PARAPET + (1.3 + own() * 1.7) * up,
    len = (side === 0 ? r.x1 - r.x0 : r.z1 - r.z0) * share,
    from = side === 0 ? r.x0 + (r.x1 - r.x0 - len) * at : r.z0 + (r.z1 - r.z0 - len) * at,
    wall = wallAt(side, r, [from, len]);
  m.set(toward(b, 0x9a_9e_a2, 0.3), Kind.Plain).box(wall, [y, y + high], { top: true });
}

/** A plant box on its kerb under a dark fan stack. */
function plantBox(k: Kit, stack: boolean): void {
  const { m, b, y, up, own } = k,
    at = edgePlace(k, [(2.6 + own() * 2.8) * up, 2 + own() * 1.6]),
    high = (1.5 + own() * 1.3) * up + (up > 1 ? PARAPET : 0),
    paint = toward(b, CASINGS[Math.floor(own() * CASINGS.length)] ?? CASINGS[0], 0.8);
  if (!at) {
    return;
  }
  m.set(paint, Kind.Plain).box(at, [y, y + high], { top: true });
  if (stack) {
    m.set(STACK, Kind.Plain).box(inset(at, 0.5), [y + high, y + high + 0.45], { top: true });
  }
}

/** A row of small units along one parapet, each a pale box. */
function units(k: Kit): void {
  const { m, b, y, own } = k,
    n = 3 + Math.floor(own() * 2),
    row = edgePlace(k, [n * 2.1 - 0.6, 1.1]),
    paint = toward(b, 0xc2_c5_c6, 0.85);
  if (!row) {
    return;
  }
  m.set(paint, Kind.Plain);
  for (let i = 0; i < n; i++) {
    m.box({ ...row, x0: row.x0 + i * 2.1, x1: row.x0 + i * 2.1 + 1.5 }, [y + 0.25, y + 1.35], { top: true });
  }
}

/** A mat of low plants on the roof's floor, its edges clear of the parapet: a green roof among the tar ones. */
function mat({ m, b, r, y, own }: Kit): void {
  const green = MATS[b.seed % MATS.length] ?? MATS[0];
  m.set(green, Kind.Plain).top(inset(r, 1.4 + own() * 0.8), y + 0.07);
}

/** The kit's boxes: the bulkhead, the screen wall, the plant boxes (one more on a `large` roof) and the units, in the stream's order. */
function pieces(k: Kit, large: number, away: number): void {
  const over = k.up > 1;
  if (k.b.crown === 'none') {
    bulkhead(k);
  }
  if (k.own() < 0.5) {
    upstand(k);
  }
  // (the fan stack on the first box only, and nearer: each piece is in the city's triangles, `budget.test.ts`)
  for (let i = 0, n = 1 + Math.min(1, large) + Math.floor(k.own() * 1.4); i < n; i++) {
    plantBox(k, i === 0 && away < FINE);
  }
  // (no row of small units on a roof over the eye: the parapet hides it)
  if (k.own() < 0.35 && !over) {
    units(k);
  }
}

/**
 * A far flat roof's kit on a building's top tier, `away` from the window (m). From `CLUTTER` to `KIT_TO` (Medium and Low have plain blocks there, so only High has it), on
 * a roof of `KIT_OVER` or higher that is wide enough.
 */
function roofKit(m: Mass, b: Building, away: number): void {
  const t = headOf(b),
    r = inset(t, 0.3),
    short = Math.min(t.x1 - t.x0, t.z1 - t.z0);
  // (a tower of the skyline keeps its kit further: they are few, and their flat heads stand against the sky)
  const to = t.y1 > TOWER ? KIT_FAR : KIT_TO;
  if (away < CLUTTER || away >= to || t.y1 < KIT_OVER || short < 9 || !FLAT.has(b.crown)) {
    return;
  }
  const own = rng(b.seed ^ 0x6b_17),
    over = t.y1 > FLOOR_UP,
    k: Kit = { m, b, r, y: t.y1, up: over ? 1.9 : 1, own, used: [] },
    large = Math.floor(((t.x1 - t.x0) * (t.z1 - t.z0)) / 300),
    green = own() < 0.1 && t.y1 < SEEN_UNDER && b.style !== 'glass',
    aerial = own() < (over ? 0.24 : 0.14);
  unlit(m);
  if (green) {
    mat(k);
  }
  pieces(k, large, away);
  const [first] = k.used;
  if (aerial && first) {
    rod(m, [(first.x0 + first.x1) / 2, t.y1 + 1.5, (first.z0 + first.z1) / 2], [5 + own() * 6, 0.35]);
  }
}

/** What stands on a building `away` from the window (m): its top's stream, and whether it is whole (a plain block has no roof kit). */
interface Top {
  rand: () => number;
  away: number;
  whole: boolean;
}

/** A building's top (`crown`), a whole building's roof kit, then its lights and its signs. */
export function topped(m: Mass, b: Building, { rand, away, whole }: Top): void {
  crown(m, b, rand);
  if (whole) {
    roofKit(m, b, away);
  }
  leds(m, b);
  signs(m, b, away);
}
