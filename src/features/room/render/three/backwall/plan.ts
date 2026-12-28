// The wall behind the viewer (`FRONT_Z`): the full rack's place and what hangs there (docs in `src/features/room/room.md`, "The back wall"). World units: x to
// the east, z out of the glass wall, heights as 2D y (down). `along` takes a world x to the wall's own frame, which the builders use as they do any wall.
import { CEIL_Y, FLOOR_Y, FRONT_Z, PIER } from '../roomplan';

/**
 * The full rack at its first place, bay `c`: the middle of its back on the floor (world), 40 cm off the wall; its front looks to the glass. `half`: half its width,
 * `d`: its depth. At the bays `a` and `b` (`spots.ts`) all that comes with it stands the same way round it.
 */
export const RACK_PLACE = { x: 11_500, z: 62_520, turn: Math.PI, half: 5601, d: 16_100, h: 38_690 } as const;
/** What hangs beside its rear posts (`BESIDE` in the rack's plan): the cable duct on its west side (its middle, its top over the floor), the strips on its east side. */
export const RACK_SIDES = { duct: { x: 5110, z: 61_620, top: 38_500 }, west: 1510, east: 2550 } as const;
/** How far in front of its posts a server comes out on its rails. */
export const RACK_REACH = 14_490;

/** A world x on this wall, for a thing `w` wide: its west side as the wall's own x (the wall looks the other way, so its x runs west). */
export const along = (x: number, w = 0): number => -x - w;

/** The rubber mat under the rack, wide enough for its duct and its strips. */
export const MAT = { x: -300, w: 23_600, z0: FRONT_Z - 25_400, h: 90 } as const;
/** The low cabinet that stands there before the rack: its body, its legs' height. */
export const CABINET = { x: 1000, w: 21_000, z: 7200, h: 7600, legs: 1300 } as const;
/** The picture over it, under the wall's lamp (2D y down). */
export const PICTURE = { x: 5000, y: -19_100, w: 13_000, h: 17_000 } as const;

/**
 * The rack's lamp: a second downlight in line with the desk's, turned to the back wall. It lights the picture and the cabinet there, later the full rack's front.
 * `cone`: its half-angle, soft from the middle out.
 */
export const RACK_LAMP = { x: 4000, z: 24_000, r: 1600, aim: { x: 9500, y: 0, z: 56_000 }, cone: 0.72 } as const;

/** The breaker panel: at eye height by the door, clear of the door's swing and of the first place for a rack or a shelf (docs/ROOM_PLACES.md). */
export const BREAKERS = { x: -35_000, y: -15_600, w: 6800, h: 9200, d: 420 } as const;
/** The conduit's height along the wall, from the breaker panel to the plate of each full rack (`plateOf` in `spots.ts`). */
export const CONDUIT = { y: FLOOR_Y - 2100, r: 190, z: 260 } as const;
/** The raceway along the walls that the cords of the bays lie in (the bench's trunk gone on, `board/render/three/skirtruns.ts`): its top over the floor, how far it stands off the wall. */
export const RACEWAY = { top: 1640, d: 360 } as const;
/** The plate over a half rack at the foot of a wall's bay, in the bay's frame (its middle): clear of the rack under it and of the shelf's board over it. */
export const HALF_OUTLET = { x: 5850, y: 12_850 } as const;

/**
 * The cable ladder under the ceiling: from the building's column along the ceiling to the wall, and along the wall to the ducts of the full racks. `y`: its rails'
 * foot; `past`: how far it goes on past the last duct.
 */
export const LADDER = {
  x: (PIER.x0 + PIER.x1) / 2,
  w: 3600,
  rail: { h: 900, t: 90 },
  y: CEIL_Y + 2900,
  z0: 900,
  /** The middle of the part along the wall. */
  z1: FRONT_Z - 4300,
  past: 2600,
  step: 5600,
} as const;

/** The air conditioner's indoor unit, high on the wall east of the rack: its cold air falls before the rack's front, its socket is on the plain wall between them. */
export const COOLER = { x: 25_600, y: CEIL_Y + 3300, w: 16_800, h: 5600, d: 4100 } as const;
