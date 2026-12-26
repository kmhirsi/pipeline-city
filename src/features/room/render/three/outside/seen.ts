// What of the city no eye in the room can ever see, so no tier builds or draws it: a building behind others, the low part of one, a tree
// down a street that the window does not look into. Four buildings in five are such. The answer is the same for every eye behind the glass
// (`sightline.ts`), so it is made once and kept in `seen.data.json`: for each building and tree, the height under which nothing on it is seen.
// Make it again when the plan or the window changes: UPDATE_SEEN=1 npx vitest run src/features/room/render/three/outside/seen.test.ts
import { GLASS_Z } from '../room3d/consts';
import { WINDOW } from '../roomplan';
import { buildings, toOutside, topOf, trees } from './plan';
import type * as detailTypes from './detail';
import { groundSeen } from './groundseen';
import type * as groundTypes from './groundseen';
import type * as planTypes from './plan';
import data from './seen.data.json';
import type { Eye } from './sightline';
import { sunReach } from './sunreach';
import { footOf } from './towers/basics';

/** The height kept for a thing that stands behind all that hides it (m); one byte a thing. */
const ALL = 255;
/** What stands out from a building's foot on every side (m): balconies, escapes, signs, lit shop fronts. */
const STANDS_OUT = 5;
/** A face turned this little (m) toward the glass counts as turned to it. */
const GRAZE = 0.01;

/** The glass's four corners: a face turned from all of them is turned from every eye in the room. */
export const GLASS: readonly Eye[] = [0, 1].flatMap((u) =>
  [0, 1].map((v) => toOutside(WINDOW.x + WINDOW.w * u, -(WINDOW.y + WINDOW.h * v), GLASS_Z)),
);

/** A building's rect with all that stands out from it; a tree's crown. */
export function rectOf(o: planTypes.Building | planTypes.Tree): planTypes.Rect {
  if ('tiers' in o) {
    const { x0, x1, z0, z1 } = footOf(o);
    return { x0: x0 - STANDS_OUT, x1: x1 + STANDS_OUT, z0: z0 - STANDS_OUT, z1: z1 + STANDS_OUT };
  }
  const r = 0.6 * o.h + 1;
  return { x0: o.x - r, x1: o.x + r, z0: o.z - r, z1: o.z + r };
}

/** The highest a thing may reach (m): over a building's roof stand its tank, its mast or its spire. */
export function reachOf(o: planTypes.Building | planTypes.Tree): number {
  return 'tiers' in o ? topOf(o) + Math.max(13, topOf(o) / 2) : 1.3 * o.h + 1;
}

/** A number for the whole plan: another one when a building or a tree has moved or grown. */
export function planMark(bs: readonly planTypes.Building[], ts: readonly planTypes.Tree[]): number {
  let h = 17;
  const add = (n: number): void => {
    // (the outer `imul` keeps 32 bits)
    h = Math.imul(Math.imul(h, 31) + Math.round(n * 100), 1);
  };
  for (const { tiers } of bs) {
    for (const t of tiers) {
      add(t.x0);
      add(t.x1);
      add(t.z0);
      add(t.z1);
      add(t.y1);
    }
  }
  for (const t of ts) {
    add(t.x);
    add(t.z);
    add(t.h);
  }
  for (const eye of GLASS) {
    for (const n of eye) {
      add(n);
    }
  }
  return h;
}

/** What the glass sees of the city's things, for the builders. */
export interface Seen extends groundTypes.GroundSeen {
  /** The height (m) under which no eye sees anything on `o`; `Infinity` when it is wholly hidden. */
  under: (o: planTypes.Building | planTypes.Tree) => number;
  /** Whether the sun's shadow map ever holds `o`: a hidden building still casts its shadow into the view. */
  casts: (o: planTypes.Building | planTypes.Tree) => boolean;
}

/** How the trees are planted: the city's detail, and what the glass sees of them (null: all). */
export interface Planting {
  city: detailTypes.CityDetail;
  seen: Seen | null;
}

const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.codePointAt(0) ?? 0);

/** What the glass sees of the plan's buildings `bs` and trees `ts`. Null when the kept answer is not this plan's: then all of it is built. */
function seenOf(bs: readonly planTypes.Building[], ts: readonly planTypes.Tree[]): Seen | null {
  if (planMark(bs, ts) !== data.plan) {
    return null;
  }
  const heights = new Map<planTypes.Building | planTypes.Tree, number>(),
    kept = bytes(data.under);
  for (const [i, o] of [...bs, ...ts].entries()) {
    const y = kept[i] ?? 0;
    heights.set(o, y === ALL ? Infinity : y);
  }
  return {
    ...groundSeen(),
    under: (o) => heights.get(o) ?? -Infinity,
    casts: (o) => sunReach(rectOf(o), reachOf(o)),
  };
}

/** The kept answer for `under` (m, from `hiddenUnder`): a byte a thing, a little low, so a place between two of the points looked from is safe. */
export function keptOf(things: readonly (planTypes.Building | planTypes.Tree)[], under: ArrayLike<number>): string {
  let out = '';
  for (const [i, o] of things.entries()) {
    const { x0, z0 } = rectOf(o),
      // (a thin thing grows to a pixel's width far off: about a metre a kilometre)
      y = (under[i] ?? 0) - 1 - Math.hypot(x0, z0) / 1000;
    const byte = Math.max(0, Math.min(ALL - 1, Math.floor(y)));
    out += String.fromCodePoint(y > reachOf(o) ? ALL : byte);
  }
  return btoa(out);
}

/** Whether a triangle (its three corners from place `v` of `pos`) may be seen: a part of it is over `under`, and it is turned to the glass. */
export function shows(pos: ArrayLike<number>, v: number, under: number): boolean {
  const at = (k: number): number => pos[3 * v + k] ?? 0,
    [ax, ay, az] = [at(0), at(1), at(2)],
    [ux, uy, uz] = [at(3) - ax, at(4) - ay, at(5) - az],
    [wx, wy, wz] = [at(6) - ax, at(7) - ay, at(8) - az];
  if (Math.max(ay, ay + uy, ay + wy) < under) {
    return false;
  }
  const nx = uy * wz - uz * wy,
    ny = uz * wx - ux * wz,
    nz = ux * wy - uy * wx,
    least = -GRAZE * Math.hypot(nx, ny, nz);
  return GLASS.some(([x, y, z]) => nx * (x - ax) + ny * (y - ay) + nz * (z - az) >= least);
}

/** The city's plan, and what the glass sees of it. */
export function seenPlan(): { blocks: planTypes.Building[]; ts: planTypes.Tree[]; seen: Seen | null } {
  const blocks = buildings(),
    ts = trees();
  return { blocks, ts, seen: seenOf(blocks, ts) };
}
