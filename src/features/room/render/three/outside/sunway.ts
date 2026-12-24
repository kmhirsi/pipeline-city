// Where the sun stands over the city at an hour (`hour.ts`), and where its shadow map looks. Pure.
import { Vector3 } from 'three';
import { sunDir } from '../roomplan';
import { VIEW_TURN } from './planview';

/**
 * Where the sun's shadow looks (`SHADOW_HALF` round it, `citybuild.ts`): the near blocks in front of the window, along the way it looks.
 */
const SHADOW_OUT = 330;
export const SHADOW_AT = new Vector3(Math.sin(VIEW_TURN) * SHADOW_OUT, 0, -Math.cos(VIEW_TURN) * SHADOW_OUT);

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How far the sun out here stands from the room's at the same hour (radians, west positive). The window sees two faces of each building
 * (`VIEW_TURN`, `planview.ts`): the ones that look south, back at us, and the ones that look west. The sun is set so that one of the two is
 * lit and the other in shade. In the morning (`SUN_TURN_AM`) it is behind us and to the right: the south faces are lit and the west ones
 * in shade. From noon on (`SUN_TURN_PM`) it is to the left and ahead: the west faces are lit, the south ones are in the sky's blue shade,
 * and the shadows lie across the streets toward us. Only near 11:30 are both faces lit. The sky shows the sun where its light comes from.
 * Through the afternoon the room's sun goes on round to the north, which would put it in front of us, the west faces in a grazing light and
 * the whole town a dull back-lit shape at the gold hour. So it is held back (`SUN_HOLD`, from 15:00 to 19:00): the low sun stays far to
 * the left, out of the window, the west faces are gold and the south ones dark, and the sky is warm at the left and cool at the right.
 */
const SUN_TURN_AM = 0.5,
  SUN_TURN_PM = 1.7,
  SUN_HOLD = 0.6;
export type Dir = [number, number, number];

/** The sun as the sky shows it. */
export const sunInSky = (hour: number): Dir => {
  const turn = SUN_TURN_AM + (SUN_TURN_PM - SUN_TURN_AM) * smooth(10, 13, hour) - SUN_HOLD * smooth(15, 19, hour);
  const [x, y, z] = sunDir(hour),
    c = Math.cos(turn),
    s = Math.sin(turn);
  return [x * c - z * s, y, x * s + z * c];
};

/**
 * The sun's light on the town. Near the horizon it is lifted (`SUN_LIFT`): a sun 6 degrees up would leave all but the tallest towers in
 * each other's shadow, and the dawn would have no light side.
 */
const SUN_LIFT = 0.14;
export const sunOutside = (hour: number): Dir => {
  const [x, y, z] = sunInSky(hour),
    lift = y + SUN_LIFT * smooth(0, 0.08, y) * (1 - smooth(0.15, 0.45, y)),
    k = Math.sqrt((1 - lift * lift) / Math.max(1 - y * y, 1e-6));
  return [x * k, lift, z * k];
};
