// The cables' still runs and what holds them (docs/render/board.md "What holds a cable"): on the building's column behind the desk, under the desk's top and down to
// the plates by the floor; and on the studio's wall. A cord goes along a wall in clips at most `PITCH` apart, down the column in one slim raceway, under the
// desk in saddles; only its ends hang, from the last holder to a plug. Pure: the cords, the holders' meshes (`cableholds3d.ts`) and the lenses read the
// same places.
import { rounded } from '@/core/render/three/geometry';
import type { RopeEnd, Solid, V3 } from '@/core/render/three/rope';
import { DESK_TOP, FLOOR_Y, TRAY } from '@/features/room/render/three/roomplan';
import { DESK_Y, SHELF_Y } from '../layout/layout';
import { SKIRT } from './studiowall/plan';

/** The most a cord runs between two holders (about 16 cm). */
export const PITCH = 3000;
/** The radius a held cord turns a corner with. */
const BEND = 150;

/** A held run: the cord's points, and the boxes that hold it (each one on its wall or under the desk's top). */
export interface HeldRun {
  pts: V3[];
  holds: Solid[];
}

/** A clip on the wall whose face is at `face`: a small block round a cord of radius `r` that passes `at` along the wall (`level`) or up it. */
export function wallClip([x, y, z]: V3, { r, level, face = 0 }: { r: number; level?: boolean; face?: number }): Solid {
  const across = r + 32,
    along = 85,
    [hx, hy] = level === true ? [along, across] : [across, along];
  return { min: [x - hx, y - hy, face], max: [x + hx, y + hy, z + r + 26] };
}

/** The heights from `a` down to `b`, both held, no two more than `PITCH` apart. */
export function heights(a: number, b: number): number[] {
  const n = Math.max(1, Math.ceil((a - b) / PITCH));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** The end a cord hangs on from: the last point of a run, the cord going on the way it came. */
export function runEnd(pts: readonly V3[], which: 'first' | 'last'): RopeEnd {
  const [p, q] = which === 'last' ? [pts.at(-1), pts.at(-2)] : [pts[0], pts[1]],
    at = p ?? [0, 0, 0],
    by = q ?? at,
    d: V3 = [at[0] - by[0], at[1] - by[1], at[2] - by[2]],
    l = Math.hypot(...d) || 1;
  return { at, dir: [d[0] / l, d[1] / l, d[2] / l] };
}

/** The desk's top and its underside (world y). */
const top = (): number => -DESK_Y,
  under = (): number => -(DESK_Y + DESK_TOP);

/** The raceway on the column, between the two plates: its middle, its half width, its depth and its foot, over the plates. The cords come down in it side by side. */
const RACE = { x: -5760, half: 330, depth: 300, foot: 4700 - FLOOR_Y, mid: 150 } as const;
/** Each cord's place in the raceway: the power strip's by the tray, the monitor's, the PC's. */
const LANE = { strip: RACE.x - 190, monmains: RACE.x, pcmains: RACE.x + 190 } as const;
/** Where a cord leaves the raceway. */
const raceEnd = (x: number): V3 => [x, RACE.foot, RACE.mid];

/** How far under the desk's top the mains cords go to the column, and the ISP's lead over them. */
const CORDS_UNDER = 250,
  LEAD_UNDER = 78;

/** A mains cord from the desk's hole (at `hole`, over the top) under the desk to the column and down in the raceway to its foot. */
export function mainsRun(id: 'pcmains' | 'monmains', [x, y, z]: V3): V3[] {
  const h = under() - CORDS_UNDER,
    lane = LANE[id],
    // (the two go side by side: the PC's by the wall, the monitor's in front of it)
    back = id === 'pcmains' ? RACE.mid : RACE.mid + 190;
  const pts: V3[] = [
    [x, y, z],
    [x, h, z],
    [x, h, back],
    [lane, h, back],
  ];
  if (back !== RACE.mid) {
    pts.push([lane, h, RACE.mid]);
  }
  return rounded([...pts, raceEnd(lane)], BEND);
}

/** The power strip's cord from its end at `at` along the tray's floor (`floor`), over the tray's back under the desk (`under`, layout y) and down in the raceway. */
export function stripRun([x, y, z]: V3, { floor, under: ceiling }: { floor: number; under: number }): V3[] {
  const lane = LANE.strip,
    over = -(ceiling + TRAY.drop - 200),
    back = TRAY.z0 + 260;
  return rounded(
    [
      [x, y, z],
      [x - 320, y, z],
      [x - 760, floor, z],
      [lane, floor, back],
      [lane, over, back],
      [lane, over, RACE.mid],
      raceEnd(lane),
    ],
    250,
  );
}

/** How far under the desk's top the video cable goes, and its place from the wall over the tray. */
const VIDEO_UNDER = 110;

/** The video cable from the desk's hole (at `hole`) under the desk to the grommet behind the monitor (at `to`). */
export function videoRun([x, y, z]: V3, to: V3): V3[] {
  const h = under() - VIDEO_UNDER;
  return rounded([[x, y, z], [x, h, z], [x - 500, h, z], [x - 1500, h, to[2]], [to[0], h, to[2]], to], BEND);
}

/** What stands in the room whatever is plugged in: the raceway, the saddle that holds the cords on their way to it, and the video cable's clips (`to`: its grommet). */
export function roomHolds(to: { x: number; z: number }): Solid[] {
  const u = under(),
    saddle = -4700,
    east = -5500,
    west = to.x + 700,
    n = Math.ceil((east - west) / PITCH);
  return [
    { min: [RACE.x - RACE.half, RACE.foot, 0], max: [RACE.x + RACE.half, u - 420, RACE.depth] },
    { min: [saddle - 90, u - CORDS_UNDER - 106, 0], max: [saddle + 90, u, 450] },
    ...Array.from({ length: n + 1 }, (_, i): Solid => {
      const x = east + ((west - east) * i) / n;
      return { min: [x - 85, u - VIDEO_UNDER - 98, to.z - 100], max: [x + 85, u, to.z + 100] };
    }),
  ];
}

/** Where the ISP's lead goes up the column: over its plate under the desk, and behind the monitor over it. The LAN lead goes down beside it. */
const ISP_X = { low: -7046, high: -6900 } as const,
  LAN_X = { down: -5600, end: -4700 } as const;
/** How far under the router's shelf the two leads come to the wall, and how high over the desk the LAN lead leaves it. */
const FROM_SHELF = { isp: 2000, lan: 1500 } as const,
  LAN_UP = 2600;

/** The ISP's lead of radius `r`, held: from over the plate up the column, under the desk to its hole (`hole`: its place in it), along the desk's back edge and up behind the monitor to under the shelf. */
export function ispRun(r: number, hole: { x: number; z: number }): HeldRun {
  const z = r + 42,
    foot = RACE.foot + 700,
    low = under() - LEAD_UNDER,
    desk = top() + r + 18,
    high = -SHELF_Y - FROM_SHELF.isp;
  const pts = rounded(
    [
      [ISP_X.low, foot, z],
      [ISP_X.low, low, z],
      [hole.x, low, z],
      [hole.x, low, hole.z],
      [hole.x, desk, hole.z],
      [hole.x, desk, z],
      [ISP_X.high, desk, z],
      [ISP_X.high, high, z],
    ],
    BEND,
  );
  return {
    pts,
    holds: [
      ...heights(low - 900, foot + 60).map((y) => wallClip([ISP_X.low, y, z], { r })),
      { min: [ISP_X.low + 500, low - r - 26, 0], max: [ISP_X.low + 670, under(), z + r + 26] },
      ...heights(high - 60, desk + 900).map((y) => wallClip([ISP_X.high, y, z], { r })),
    ],
  };
}

/** The LAN lead of radius `r`, held: from under the shelf down behind the monitor, and along the wall to where it goes to the case. */
export function lanRun(r: number): HeldRun {
  const z = r + 42,
    high = -SHELF_Y - FROM_SHELF.lan,
    y = top() + LAN_UP;
  return {
    pts: rounded(
      [
        [LAN_X.down, high, z],
        [LAN_X.down, y, z],
        [LAN_X.end, y, z],
      ],
      BEND,
    ),
    holds: [
      ...heights(high - 60, y + 700).map((h) => wallClip([LAN_X.down, h, z], { r })),
      wallClip([LAN_X.end - 60, y, z], { r, level: true }),
    ],
  };
}

/** A cord on the studio's wall: from the floor in front of it (`floor`, world y) up its skirting and its face (`face`, z) at `x` to its last clip at height `to`. */
export function studioRise({
  x,
  floor,
  face,
  to,
  r,
}: {
  x: number;
  floor: number;
  face: number;
  to: number;
  r: number;
}): HeldRun {
  const z = face + r + 62,
    front = face + SKIRT.d + r + 30,
    over = floor + SKIRT.h + r + 60,
    y = floor + r + 4;
  return {
    pts: rounded(
      [
        [x, y, front + 900],
        [x, y, front],
        [x, over, front],
        [x, over + 350, z],
        [x, to, z],
      ],
      BEND,
    ),
    holds: [
      ...heights(to - 60, over + 600).map((h) => wallClip([x, h, z], { r, face })),
      wallClip([x, floor + SKIRT.h / 2, front], { r, face: face + SKIRT.d }),
    ],
  };
}
