// The wall behind the viewer (`FRONT_Z`): the full rack's place and what hangs there (docs in `src/features/room/room.md`, "The back wall"). World units: x to
// the east, z out of the glass wall, heights as 2D y (down). `along` takes a world x to the wall's own frame, which the builders use as they do any wall.
import type { Room } from '@/core/render/three/camera';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, PIER } from '../roomplan';

/** The full rack: the middle of its back on the floor (world), 40 cm off the wall; its front looks to the glass. `half`: half its width, `d`: its depth. */
export const RACK_PLACE = { x: 11_500, z: 62_520, turn: Math.PI, half: 5601, d: 16_100, h: 38_690 } as const;
/** What hangs beside its rear posts (`BESIDE` in the rack's plan): the cable duct on its west side (its middle, its top over the floor), the strips on its east side. */
export const RACK_SIDES = { duct: { x: 5110, z: 61_620, top: 38_500 }, west: 1510, east: 2550 } as const;
/** How far in front of its posts a server comes out on its rails. */
export const RACK_REACH = 14_490;

/** A world x on this wall, for a thing `w` wide: its west side as the wall's own x (the wall looks the other way, so its x runs west). */
export const along = (x: number, w = 0): number => -x - w;

/**
 * The backing panel behind the rack and the mat under it (units of the wall's frame below them): both are as wide as the low cabinet that stands there first, so
 * neither the wall nor the floor keeps the light of what is gone. `top`: under the wall's lamp.
 */
export const PANEL = { x: -300, w: 23_600, top: -19_600, d: 340 } as const;
export const MAT = { z0: FRONT_Z - 25_400, h: 90 } as const;
/** The low cabinet that stands there before the rack: its body, its legs' height. */
export const CABINET = { x: 1000, w: 21_000, z: 7200, h: 7600, legs: 1300 } as const;
/** The picture over it, under the wall's lamp (2D y down). */
export const PICTURE = { x: 5000, y: -19_100, w: 13_000, h: 17_000 } as const;

/**
 * The rack's lamp: a second downlight in line with the desk's, turned to the back wall. It lights the picture and the cabinet there, later the full rack's front.
 * `cone`: its half-angle, soft from the middle out.
 */
export const RACK_LAMP = { x: 4000, z: 24_000, r: 1600, aim: { x: 9500, y: 0, z: 56_000 }, cone: 0.72 } as const;

/** The breaker panel: at eye height by the door, clear of the door's swing. */
export const BREAKERS = { x: -29_600, y: -15_600, w: 6800, h: 9200, d: 420 } as const;
/** The rack's own outlet, on the backing panel beside it (its middle), and the conduit's height along the wall. */
export const OUTLET = { x: 2600, y: FLOOR_Y - 9000 } as const;
export const CONDUIT = { y: FLOOR_Y - 2100, r: 190, z: 260 } as const;

/** The cable ladder under the ceiling: from the building's column along the ceiling to the wall, and along the wall to the rack. `y`: its rails' foot. */
export const LADDER = {
  x: (PIER.x0 + PIER.x1) / 2,
  w: 3600,
  rail: { h: 900, t: 90 },
  y: CEIL_Y + 2900,
  z0: 900,
  /** The middle of the part along the wall. */
  z1: FRONT_Z - 4300,
  x1: RACK_SIDES.duct.x + 2600,
  step: 5600,
} as const;

/** The air conditioner's indoor unit, high on the wall east of the rack, and the trunk its pipes go to the corner in. */
export const COOLER = { x: 25_600, y: CEIL_Y + 3300, w: 16_800, h: 5600, d: 4100 } as const;
export const TRUNK = { y: COOLER.y + 3400, h: 1300, d: 1100, x1: EAST_X } as const;

/** What the eye keeps out of at the back wall (world boxes, y up; `eyeBlocks` has the rest of the room): the full rack, or the low cabinet and its plant. */
export function rackBlocks(full: boolean): Room[] {
  const { x, z, half, d, h } = RACK_PLACE,
    c = CABINET;
  return [
    full
      ? {
          x0: x - half - RACK_SIDES.west,
          x1: x + half + RACK_SIDES.east,
          y0: -FLOOR_Y,
          y1: h - FLOOR_Y,
          z0: z - d,
          z1: z,
        }
      : { x0: c.x, x1: c.x + c.w, y0: -FLOOR_Y, y1: c.legs + c.h + 5000 - FLOOR_Y, z0: FRONT_Z - c.z, z1: FRONT_Z },
  ];
}
