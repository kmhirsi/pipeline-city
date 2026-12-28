// The power at the racks' places: the steel conduit from the breaker panel along the back wall, the plate of the wall circuit beside each full rack, and the plate over
// a half rack at the foot of a bay, fed from the raceway along the skirting.
import { Group } from 'three';
import { SEG, rod } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import type { V3 } from '@/core/render/three/rope';
import { holders } from '@/features/board/render/three/cableholds3d';
import { wallClip } from '@/features/board/render/three/roomruns';
import { platesPlan } from '@/features/board/render/three/studiowall/plan';
import { addMains } from '@/features/board/render/three/studiowall/still';
import { BAYS, plateOf } from '../spots';
import type * as spotsTypes from '../spots';
import { BREAKERS, CONDUIT, HALF_OUTLET, RACEWAY, along } from './plan';

const { y: LOW, r: R, z: Z } = CONDUIT;
const steel = (): ReturnType<typeof mat> => mat(0x4e_53_60, { metalness: 0.6, roughness: 0.42 });

/** The middle of a full rack's plate: its x on the wall (the wall's own), its height (y up). */
function plateAt(bay: spotsTypes.BayId): { x: number; y: number } {
  const [x, y] = plateOf(bay, true);
  return { x: along(x), y };
}

/** The conduit, in the wall's frame: down from the breaker panel and along the wall over the skirting to the plate of this bay; its saddles. */
export function conduit(bay: spotsTypes.BayId): Group {
  const g = new Group(),
    m = steel(),
    x0 = along(BREAKERS.x + BREAKERS.w / 2),
    x1 = plateAt(bay).x,
    corner: V3 = [x0, -LOW, Z],
    n = Math.max(1, Math.round(Math.abs(x1 - x0) / 8500));
  g.add(rod({ a: [x0, -(BREAKERS.y + BREAKERS.h - 100), Z], b: corner, r: R, sides: SEG.part }, m));
  g.add(rod({ a: corner, b: [x1, -LOW, Z], r: R, sides: SEG.part }, m));
  g.add(
    holders([
      ...[-8000, -14_000].map((h) => wallClip([x0, h, Z], { r: R })),
      ...Array.from({ length: n }, (_, k) =>
        wallClip([x0 + ((x1 - x0) * (k + 0.6)) / n, -LOW, Z], { r: R, level: true }),
      ),
    ]),
  );
  return g;
}

/** The plate beside the full rack of this bay, in the wall's frame, and the conduit up to it. */
export function wallPlate(bay: spotsTypes.BayId): Group {
  const g = new Group(),
    { x, y } = plateAt(bay);
  g.add(rod({ a: [x, -LOW, Z], b: [x, y - 700, Z], r: R, sides: SEG.part }, steel()));
  addMains(g, platesPlan({ isp: [0, 0], mains: [x, y], z: 0 }));
  return g;
}

/** The plate over the half rack at the foot of this bay (in the room), and the raceway's branch up to it. */
export function halfPlate(bay: spotsTypes.BayId): Group {
  const g = new Group(),
    { x, y } = HALF_OUTLET,
    { at } = BAYS[bay];
  g.position.set(at.x, at.y, at.z);
  g.rotation.y = at.turn;
  g.add(holders([{ min: [x - 250, RACEWAY.top, 0], max: [x + 250, y, 250] }]));
  addMains(g, platesPlan({ isp: [0, 0], mains: [x, y], z: 0 }));
  return g;
}
