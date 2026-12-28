// The ways of the room's air round the air conditioner: the cold air falls from the outlet and goes to the fronts of the servers, their warm air rises behind them
// and comes back under the ceiling into the intake. World units. Pure.
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { CEIL_Y, FLOOR_Y, FRONT_Z } from '@/features/room/render/three/roomplan';

export type P3 = readonly [number, number, number];
/** The unit in the room (world units): its middle, half its width, its foot and its top. */
export interface Spot {
  x: number;
  half: number;
  y0: number;
  y1: number;
}
/** Which air: `cold` out of the unit, `warm` back to it. */
export type Kind = 'cold' | 'warm';
type Lane = readonly [number, number];

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const { half: RH, z: RZ, d: RD, h: RACK_H } = RACK_PLACE,
  FLOOR = -FLOOR_Y,
  CEIL = -CEIL_Y;

/** From the outlet, out into the room, and down to the front of the full rack; without one, on to the machines at the desk. */
function coldWay(s: Spot, [u, v]: Lane, rackX: number | null): P3[] {
  const x = s.x + mix(-0.92, 0.92, u) * s.half,
    out: P3[] = [
      [x, s.y0 + 250, FRONT_Z - 1700],
      [x - 900, s.y0 - 1100, FRONT_Z - 4600],
      [mix(x, rackX ?? RACK_PLACE.x, 0.18), s.y0 - mix(3600, 5600, v), FRONT_Z - 12_500],
    ];
  if (rackX !== null) {
    const y = FLOOR + mix(0.93, 0.1, v) * RACK_H,
      to = rackX + mix(0.86, -0.86, u) * RH;
    return [
      ...out,
      [mix(x, rackX, 0.55), mix(s.y0 - 6000, y, 0.6), RZ - RD - mix(7000, 12_000, (u * 7.3 + v * 3.1) % 1)],
      [mix(to, rackX, 0.1), y, RZ - RD - 3600],
      [to, y, RZ - RD + 500],
    ];
  }
  return [
    ...out,
    [x - 9000, mix(4000, -4000, v), 44_000],
    [x - 21_000, mix(-3000, -11_000, v), 27_000],
    [x - 32_000, mix(-6000, -15_000, v), 15_000],
  ];
}

/** Up behind the rack, under the ceiling, and down into the intake; without a rack, from over the desk. */
function warmWay(s: Spot, [u, v]: Lane, rackX: number | null): P3[] {
  const into = s.x + mix(-0.9, 0.9, u) * s.half,
    top = CEIL - mix(700, 1700, (u * 5.7 + v * 3.3) % 1),
    end: P3[] = [
      [into - 1500, top, FRONT_Z - 3600],
      [into, mix(s.y1, CEIL, 0.55), FRONT_Z - 2300],
      [into, s.y1 - 150, FRONT_Z - 1900],
    ];
  if (rackX !== null) {
    const x = rackX + mix(-0.8, 0.8, u) * RH;
    return [
      [x, FLOOR + mix(0.3, 0.9, v) * RACK_H, RZ + 600],
      [x, FLOOR + RACK_H * 0.98, RZ + mix(2200, 4600, v)],
      [x + 1200, top - 500, RZ + mix(-1500, 3600, v)],
      [mix(x, into, 0.55), top, FRONT_Z - 5200],
      ...end,
    ];
  }
  const x = s.x - mix(36_000, 24_000, u);
  return [
    [x, mix(2000, 8000, v), 12_000],
    [x + 2500, 19_000, 19_000],
    [x + 9000, top - 900, 34_000],
    [mix(x, into, 0.75), top, 56_000],
    ...end,
  ];
}

/** The way of the lane at (`u`, `v`), each 0 to 1, for the unit at `spot`. `rackX`: the middle of the full rack, null: none stands. */
export const wayOf = (kind: Kind, { spot, rackX }: { spot: Spot; rackX: number | null }, lane: Lane): P3[] =>
  (kind === 'cold' ? coldWay : warmWay)(spot, lane, rackX);
