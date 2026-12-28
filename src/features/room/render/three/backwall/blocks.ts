// What the eye keeps out of at the walls (docs in `src/features/room/room.md`, "The back wall"): the racks that stand there, else the low cabinet and its plant.
import type { Room } from '@/core/render/three/camera';
import { outOf } from '@/core/render/three/stand';
import { FLOOR_Y, FRONT_Z, RACK_SPOT } from '../roomplan';
import { bayOf, rackSpot } from '../spots';
import type * as backwallTypes from './backwall';
import { cabinetStays } from './backwall';
import { CABINET, RACK_PLACE, RACK_SIDES } from './plan';

/** A rack in its own frame: its ends across, its height, its depth. */
const BODY = {
  full: {
    x: [-RACK_PLACE.half - RACK_SIDES.east, RACK_PLACE.half + RACK_SIDES.west],
    h: RACK_PLACE.h,
    d: RACK_PLACE.d,
  },
  half: { x: [-RACK_SPOT.w / 2, RACK_SPOT.w / 2], h: RACK_SPOT.h, d: RACK_SPOT.z1 - RACK_SPOT.z0 },
} as const;

/** The box of a rack at a wall (world, y up); none under the desk, which has its own. */
function boxOf({ place, kind }: backwallTypes.RackAt): Room[] {
  if (!bayOf(place)) {
    return [];
  }
  const at = rackSpot(place, { x1: 0 }),
    { x, h, d } = BODY[kind],
    a = outOf(at, [x[0], 0, 0]),
    b = outOf(at, [x[1], h, d]);
  return [
    {
      x0: Math.min(a[0], b[0]),
      x1: Math.max(a[0], b[0]),
      y0: a[1],
      y1: b[1],
      z0: Math.min(a[2], b[2]),
      z1: Math.max(a[2], b[2]),
    },
  ];
}

/** What the eye keeps out of at the walls (world boxes, y up; `eyeBlocks` has the rest of the room). */
export function rackBlocks(shown: backwallTypes.RacksShown): Room[] {
  const c = CABINET,
    cabinet = {
      x0: c.x,
      x1: c.x + c.w,
      y0: -FLOOR_Y,
      y1: c.legs + c.h + 5000 - FLOOR_Y,
      z0: FRONT_Z - c.z,
      z1: FRONT_Z,
    };
  return [...shown.racks.flatMap((r) => boxOf(r)), ...(cabinetStays(shown) ? [cabinet] : [])];
}
