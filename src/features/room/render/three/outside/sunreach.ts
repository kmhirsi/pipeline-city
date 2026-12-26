// Whether a thing of the city ever stands in the box of the sun's shadow map (`citybuild.ts`), at any hour of the day. Pure.
import { Vector3 } from 'three';
import type * as gridTypes from './plangrid';
import { SHADOW_AT, sunOutside } from './sunway';

/** The sun's shadow covers this square round the near blocks (m, each way from its middle), as seen from the sun. */
export const SHADOW_HALF = 420;
/** The hours looked at (h), and how much wider the box is taken for the sun's way between two of them (m). */
const EACH = 0.1,
  SPARE = 15;

/** The two axes of the shadow map's square at each hour with the sun up. */
const SQUARES = Array.from({ length: Math.round(24 / EACH) }, (_, i) => new Vector3(...sunOutside(i * EACH)))
  .filter((sun) => sun.y > 0)
  .map((sun) => {
    const across = new Vector3(0, 1, 0).cross(sun).normalize();
    return { across, up: sun.clone().cross(across).normalize() };
  });

/** Whether the shadow map holds a part of the block on `r` from the ground to `top` (m) at some hour. */
export function sunReach({ x0, x1, z0, z1 }: gridTypes.Rect, top: number): boolean {
  const mid = new Vector3((x0 + x1) / 2, top / 2, (z0 + z1) / 2).sub(SHADOW_AT),
    [hx, hy, hz] = [(x1 - x0) / 2, top / 2, (z1 - z0) / 2],
    within = (axis: Vector3): boolean =>
      Math.abs(mid.dot(axis)) <=
      SHADOW_HALF + SPARE + Math.abs(axis.x) * hx + Math.abs(axis.y) * hy + Math.abs(axis.z) * hz;
  return SQUARES.some(({ across, up }) => within(across) && within(up));
}
