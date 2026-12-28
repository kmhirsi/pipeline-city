// The half rack's way out from under the desk (docs/render/rack.md "The half rack rolls out"): straight to the room on its castors, up over the rug's edge; and the
// same way from the foot of a shelf. Pure, in the room's units.
import { DESK_D, RACK_SPOT, RUG } from '@/features/room/render/three/roomplan';
import type * as bendsTypes from './gear/bends';
import type * as layoutTypes from './gear/layout';
import { mm } from './plan';

/** How far it comes: its rear clears the desk's front edge, so a person has 55 cm behind it (a supply needs 33). */
export const ROLL = DESK_D + 800 - RACK_SPOT.z0;
/** How long it takes (s). */
export const ROLL_S = 2.2;
/** The castors under its front and its rear: their distance from its rear (mm). */
export const WHEELS = { rear: 24, front: 429 } as const;

/**
 * Where it stands at the share `u` of its way (0 to 1): how far out, how high its foot is over the floor there, its tilt back (rad) while only its front is on the
 * rug. `rug`: there is one on its way, as before the desk; from the foot of a shelf it goes over the bare floor.
 */
export function rollAt(u: number, rug = true): { z: number; y: number; tilt: number } {
  const t = Math.max(0, Math.min(1, u)),
    z = ROLL * t * t * (3 - 2 * t);
  if (!rug) {
    return { z, y: 0, tilt: 0 };
  }
  // (a wheel comes up onto the pile over a hand's width)
  const over = (wheel: number): number => {
      const k = Math.max(0, Math.min(1, (RACK_SPOT.z0 + z + mm(wheel) - RUG.z0) / 600));
      return RUG.h * k * k * (3 - 2 * k);
    },
    [rear, front] = [over(WHEELS.rear), over(WHEELS.front)],
    tilt = Math.atan2(front - rear, mm(WHEELS.front - WHEELS.rear));
  return { z, y: rear - mm(WHEELS.rear) * Math.tan(tilt), tilt };
}

type Ways = layoutTypes.GearPlan['ways'];

/** Where its leads go to, seen from the rack `z` out: the sockets stay on the wall, so they are that much farther behind it. */
export function farther({ a, b, data }: Ways, z: number): Ways {
  const back = ([x, y, w]: bendsTypes.Corner): layoutTypes.V3 => [x, y, w - z / mm(1)],
    point = (p: layoutTypes.WallPoint): layoutTypes.WallPoint => ({ ...p, at: back(p.at) }),
    [first] = data.via ?? [],
    // (the cable to the router has its slack on the floor: it hangs from the rack's post, lies there, and goes up at the wall)
    lie = first && z > 0 ? first[1] - (first[1] - 8) * Math.min(1, z / mm(200)) : 0,
    slack: layoutTypes.V3[] =
      first && z > 0
        ? [
            [first[0] + 34, lie, -20 - 0.12 * (z / mm(1))],
            [first[0], lie, first[2] - 0.9 * (z / mm(1))],
          ]
        : [];
  return {
    a: point(a),
    b: b && point(b),
    data: { ...data, at: back(data.at), ...(data.via ? { via: [...slack, ...data.via.map((p) => back(p))] } : {}) },
  };
}
