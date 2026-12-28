// How far apart the places of the room are for a network cable: rough numbers, only to find the nearest switch.

import { shelfOf } from '@/worker/game/site/places';
import type * as places from '@/worker/game/site/places';

/** Centimetres from the west wall, and from the glass. */
const POINTS: Readonly<Record<string, readonly [number, number]>> = {
  desk: [260, 20],
  bench: [100, 20],
  under: [340, 35],
  w: [10, 180],
  a: [170, 355],
  b: [250, 355],
  c: [335, 355],
  d: [420, 355],
  e: [500, 355],
};
/** The router is over the desk. */
export const ROUTER: places.PlaceId = 'desk';

/** The cable goes along the walls: no way across the room. A thing with no place counts as at the desk. */
export function apart(a: places.PlaceId | null, b: places.PlaceId | null): number {
  const [p, q] = [a, b].map((id) => POINTS[shelfOf(id) ?? id ?? ROUTER] ?? [0, 0]);
  return p && q ? Math.abs((p[0] ?? 0) - (q[0] ?? 0)) + Math.abs((p[1] ?? 0) - (q[1] ?? 0)) : 0;
}
