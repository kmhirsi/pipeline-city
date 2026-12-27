// The cable ladder under the ceiling: two rails with rungs between them on threaded rods, from the building's column to the back wall and along it to the
// rack; the network cables lie on it, from the router up the column to the rack's head.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, post, rectBox, tube } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { pvcMat } from '@/core/render/three/cordmats';
import type { V3 } from '@/core/render/three/rope';
import { CEIL_Y, FLOOR_Y } from '../roomplan';
import { LADDER, RACK_SIDES } from './plan';

/** The cables on it: their tones (the network's cyan patch cables and a dark one), and a cable's radius. */
const CABLES = [0x1f_66_78, 0x1f_66_78, 0x2a_2d_32, 0x1f_66_78],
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

/** The cables: up the column from the router (`from`: its shelf's end), along the ladder, down into the duct beside the rack. */
function cables(g: Group, from: V3): void {
  const lie = -LADDER.y + 200,
    back = LADDER.z1,
    { duct } = RACK_SIDES,
    head = duct.top - FLOOR_Y;
  for (const [k, tone] of CABLES.entries()) {
    const off = (k - 1.5) * 330,
      x = LADDER.x + off,
      x1 = duct.x + off * 0.8;
    const pts: V3[] = [
      [from[0] + off * 0.7, from[1], from[2]],
      [from[0] + off * 0.7, from[1] + 3000, from[2]],
      [x, lie - 2600, from[2] + 40],
      [x, lie, from[2] + 2400],
      [x, lie, 20_000],
      [x + off * 0.3, lie, 41_000],
      [x, lie, back - 3000],
      [x + 1500, lie, back + off * 0.8],
      [(x + x1) / 2, lie, back + off * 0.8],
      [x1 - 2200, lie, back + off * 0.7],
      [x1 - 200, lie - 500, back + off * 0.3],
      [x1, head + 900, duct.z + 700],
      [x1, head - 900, duct.z],
      [x1, head - 2600, duct.z],
    ];
    g.add(tube(pts, { r: R, sides: SEG.cord, segs: 90 }, pvcMat(tone)));
  }
}

/** The ladder and its cables, in the world. `from`: where the cables leave the router's shelf. */
export function cableLadder(from: V3): Group {
  const g = new Group(),
    steel = mat(0x4e_53_60, { metalness: 0.6, roughness: 0.42 });
  g.name = 'cable ladder';
  run(g, { a: LADDER.z0, b: LADDER.z1 + LADDER.w / 2, at: LADDER.x, turned: false }, steel);
  run(g, { a: LADDER.x + LADDER.w / 2, b: LADDER.x1, at: LADDER.z1, turned: true }, steel);
  cables(g, from);
  return g;
}
