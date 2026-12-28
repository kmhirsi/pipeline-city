// The cable ladder under the ceiling: two rails with rungs between them on threaded rods, from the building's column to the back wall and along it to each full
// rack; the network cables lie on it, from the router up the column to the racks' heads.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, post, rectBox, tube } from '@/core/render/three/geometry';
import { TOUCH, mat } from '@/core/render/three/materials';
import { pvcMat } from '@/core/render/three/cordmats';
import type { V3 } from '@/core/render/three/rope';
import { CEIL_Y, FLOOR_Y } from '../roomplan';
import { BAYS } from '../spots';
import { LADDER, RACK_PLACE, RACK_SIDES } from './plan';

/** The bays that take a full rack. */
export type FullBay = 'a' | 'b' | 'c';

/** The cables of each rack on it: the tone of each (the network's cyan patch cables and dark ones), and its lane from the ladder's middle, so no two bays' cables cross. */
const DARK = 0x2a_2d_32,
  LANES: Readonly<Record<FullBay, readonly { lane: number; tone: number }[]>> = {
    a: [
      { lane: -4.4, tone: DARK },
      { lane: -3.7, tone: TOUCH },
    ],
    b: [
      { lane: -3, tone: DARK },
      { lane: -2.3, tone: TOUCH },
    ],
    c: [TOUCH, TOUCH, DARK, TOUCH].map((tone, k) => ({ lane: k - 1.5, tone })),
  },
  /** A cable's radius. */
  R = 95;

/** A rung's or a rod's place along a run from `a` to `b`, no two more than `step` apart. */
function places(a: number, b: number, step: number): number[] {
  const n = Math.ceil((b - a) / step);
  return Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
}

/** A run along z (`turned`: along x) from `a` to `b`, its middle at `at` on the other axis. */
function run(
  g: Group,
  { a, b, at, turned }: { a: number; b: number; at: number; turned: boolean },
  m: threeTypes.Material,
): void {
  const { w, rail, y, step } = LADDER,
    box = (u: readonly [number, number], v: readonly [number, number], [top, h]: readonly [number, number]) =>
      turned
        ? rectBox({ x: u[0], y: top, w: u[1] - u[0], h }, v[0], v[1], m)
        : rectBox({ x: v[0], y: top, w: v[1] - v[0], h }, u[0], u[1], m);
  for (const side of [at - w / 2, at + w / 2 - rail.t]) {
    g.add(box([a, b], [side, side + rail.t], [y - rail.h, rail.h]));
  }
  for (const u of places(a + 500, b - 500, step / 2)) {
    g.add(box([u - 130, u + 130], [at - w / 2, at + w / 2], [y - 330, 150]));
  }
  for (const u of places(a + 1500, b - 1500, step * 3)) {
    for (const v of [at - w / 2 + 60, at + w / 2 - 60]) {
      const [x, z] = turned ? [u, v] : [v, u];
      g.add(post({ x, y, z, r: 55, h: y - CEIL_Y, sides: SEG.post }, m));
    }
  }
}

/** The middle of the duct beside the full rack of a bay (world x). */
const ductAt = (bay: FullBay): number => BAYS[bay].at.x + RACK_SIDES.duct.x - RACK_PLACE.x;

/** The cables of a bay's full rack: up the column from the router (`from`: its shelf's end), along the ladder, down into the duct beside the rack. */
export function ladderCables(bay: FullBay, from: V3): Group {
  const g = new Group(),
    lie = -LADDER.y + 200,
    back = LADDER.z1,
    { duct } = RACK_SIDES,
    head = duct.top - FLOOR_Y,
    to = ductAt(bay),
    // (to the east or to the west along the wall)
    s = Math.sign(to - LADDER.x),
    lanes = LANES[bay],
    mid = (lanes.length - 1) / 2;
  g.name = `ladder cables ${bay}`;
  for (const [k, { lane, tone }] of lanes.entries()) {
    const off = lane * 330,
      x = LADDER.x + off,
      own = (k - mid) * 330,
      x1 = to + own * 0.8;
    const pts: V3[] = [
      [from[0] + off * 0.7, from[1], from[2]],
      [from[0] + off * 0.7, from[1] + 3000, from[2]],
      [x, lie - 2600, from[2] + 40],
      [x, lie, from[2] + 2400],
      [x, lie, 20_000],
      [x + own * 0.3, lie, 41_000],
      [x, lie, back - 3000],
      [x + s * 1500, lie, back + off * 0.8],
      [(x + x1) / 2, lie, back + off * 0.8],
      [x1 - s * 2200, lie, back + off * 0.7],
      [x1 - s * 200, lie - 500, back + off * 0.3],
      [x1, head + 900, duct.z + 700],
      [x1, head - 900, duct.z],
      [x1, head - 2600, duct.z],
    ];
    g.add(tube(pts, { r: R, sides: SEG.cord, segs: 90 }, pvcMat(tone)));
  }
  return g;
}

const steel = (): threeTypes.Material => mat(0x4e_53_60, { metalness: 0.6, roughness: 0.42 });

/** The ladder from the building's column along the ceiling to the back wall, in the world. */
export function ladderTrunk(): Group {
  const g = new Group();
  g.name = 'cable ladder';
  run(g, { a: LADDER.z0, b: LADDER.z1 + LADDER.w / 2, at: LADDER.x, turned: false }, steel());
  return g;
}

/** The ladder along the back wall from there to the duct of this bay. */
export function ladderAlong(bay: FullBay): Group {
  const g = new Group(),
    to = ductAt(bay),
    s = Math.sign(to - LADDER.x),
    ends = [LADDER.x + (s * LADDER.w) / 2, to + s * LADDER.past] as const;
  g.name = `cable ladder ${bay}`;
  run(g, { a: Math.min(...ends), b: Math.max(...ends), at: LADDER.z1, turned: true }, steel());
  return g;
}
