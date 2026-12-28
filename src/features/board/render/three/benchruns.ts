// The way of the second PC's cords through the room (docs/render/board.md "What holds a cable"): behind the bench into a trunk along the foot of the glass, up the
// column's west edge in a raceway of its own, and under the desk. The LAN lead comes up by the keyboard's grommet and goes behind the monitor to the router's
// second port; the video cable comes up behind the switch box beside the monitor's foot. Pure (world, y up; the layout is the desk PC's).
import { rounded } from '@/core/render/three/geometry';
import type { Solid, V3 } from '@/core/render/three/rope';
import { DESK_TOP, FLOOR_Y, MONITOR_Z, PC2_SPOT } from '@/features/room/render/three/roomplan';
import { DESK_Y, MONITOR, SHELF_Y } from '../layout/layout';
import { heights, wallClip } from './roomruns';
import type * as roomrunsTypes from './roomruns';

/** The trunk along the foot of the glass: its middle, half its height, its depth, and its west end, under the cords' lanes behind the bench. */
export const TRUNK = { y: 1450 - FLOOR_Y, half: 190, depth: 360, x0: PC2_SPOT.x0 - 1500 } as const;
/** The raceway up the column, west of the ISP's plate. */
export const RISER = { x: -8190, half: 140, depth: 230 } as const;
/** Each cord's place in the raceway: the LAN lead's on the west side, the video cable's beside it. */
const LANE = { lan: RISER.x - 62, video: RISER.x + 62 } as const;
/** The raceway's foot, where the LAN lead goes into the trunk. */
export const RACEWAY_FOOT: V3 = [LANE.lan, TRUNK.y, 120];
/** How far the cords go down from the wall behind the bench: the gap between the glass and its stone. */
export const GAP_Z = 200;

/** Where the trunk takes the cords, for a machine that stands `off` from the desk's place: from the column to under a lane at `x`, and up it to `top`. */
export function trunkWay([x, top, z]: V3, off: { x: number; y: number }): V3[] {
  const y = TRUNK.y - off.y;
  return [
    [RISER.x - off.x, y, z],
    [x, y, z],
    [x, top, z],
  ];
}

const top = (): number => -DESK_Y,
  under = (): number => -(DESK_Y + DESK_TOP);

/** The switch box on the desk, east of the monitor's foot: its middle (x), its back (z) and its size. */
export const switchBox = (): { x: number; y: number; z: number; w: number; h: number; d: number } => ({
  x: MONITOR.x + MONITOR.w / 2 + 4400,
  y: top(),
  z: MONITOR_Z + 400,
  w: 1800,
  h: 420,
  d: 1200,
});
/** How far behind the box its cable comes up through the top. */
export const BEHIND_BOX = 330;

/** How far under the top the two cords go: the first PC's video cable and its clips are between them. */
const LOW = { lan: 100, video: 235 } as const;
const BEND = 150;
/** Where the LAN lead comes up in the keyboard's grommet, off the video cable's place in it (`videoHole`); and where it goes up behind the monitor. */
const IN_GROMMET = { x: -260, z: -70 } as const,
  LAN_UP_X = -6300,
  FROM_SHELF = 1500;

/** The video cable of radius `r`, from the raceway's top under the desk to the box's back. */
export function boxRun(r: number): V3[] {
  const b = switchBox(),
    low = under() - LOW.video,
    z = b.z - BEHIND_BOX,
    plug = b.y + b.h / 2;
  return rounded(
    [
      [LANE.video, under() - 700, 110],
      [LANE.video, low, 110],
      [LANE.video, low, z],
      [b.x, low, z],
      [b.x, plug, z],
      [b.x, plug, b.z + r],
    ],
    BEND,
  );
}

/** The LAN lead of radius `r`, held: from the raceway's top under the desk, up the keyboard's grommet (`hole`), along the desk's back edge and up to under the shelf. */
export function secondLan(r: number, hole: { x: number; z: number }): roomrunsTypes.HeldRun {
  const low = under() - LOW.lan,
    wall = r + 42,
    front = 260, // (in front of the ISP's lead, which it crosses)
    desk = top() + r + 18,
    high = -SHELF_Y - FROM_SHELF,
    [x, z] = [hole.x + IN_GROMMET.x, hole.z + IN_GROMMET.z],
    n = 3;
  const pts = rounded(
    [
      [LANE.lan, under() - 700, 120],
      [LANE.lan, low, 120],
      [x, low, 120],
      [x, low, z],
      [x, desk, z],
      [x, desk, front],
      [LAN_UP_X, desk, front],
      [LAN_UP_X, desk + 700, front],
      [LAN_UP_X, desk + 1100, wall],
      [LAN_UP_X, high, wall],
    ],
    BEND,
  );
  return {
    pts,
    holds: [
      ...Array.from({ length: n }, (_, i): Solid => {
        const at = RISER.x - 1400 - (i * (RISER.x - 1400 - x - 700)) / (n - 1);
        return { min: [at - 85, low - r - 26, 0], max: [at + 85, under(), 120 + r + 26] };
      }),
      ...heights(high - 60, desk + 1600).map((y) => wallClip([LAN_UP_X, y, wall], { r })),
    ],
  };
}

/** The trunk, the raceway, and the saddle of the video cable under the desk. */
export function benchHolds(): Solid[] {
  const u = under(),
    { x, half, depth } = RISER;
  return [
    { min: [TRUNK.x0, TRUNK.y - TRUNK.half, 0], max: [x + half, TRUNK.y + TRUNK.half, TRUNK.depth] },
    { min: [x - half, TRUNK.y + TRUNK.half - 40, 0], max: [x + half, u - 420, depth] },
    { min: [LANE.video - 90, u - LOW.video - 88, 1500], max: [LANE.video + 90, u, 1670] },
  ];
}
