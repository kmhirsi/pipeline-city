// Where our building stands in the city (`plan.ts`): the room's frame in the outside's metres, the building's turn from the grid, and the
// blocks of the grid that the window can see. Pure.
import { FLOOR_Y, WALL_T } from '../roomplan';
import { blockRect } from './plangrid';
import type * as gridTypes from './plangrid';

/** Room units per metre: the room is built at real sizes. */
export const M = 18_700;
/**
 * The room's floor above the street (m): the twentieth floor or so. The window looks over the roofs of the near walk-ups, level with the
 * heads of the taller blocks among them, to the far town; higher, the near town is a map of roofs and its walls do not show.
 */
export const FLOOR_UP = 68;

/**
 * How far our building stands turned from the grid (radians, to the right, about the plumb line through the room's middle at the glass). A
 * window square to the grid sees one face of each building, the one that looks back at it, and the town is flat. Turned, it sees two faces of
 * each, one in the sun and one in shade, and the streets run off at a slant.
 */
export const VIEW_TURN = 0.75;
const TURN_C = Math.cos(VIEW_TURN),
  TURN_S = Math.sin(VIEW_TURN);

/** A room point (world units) in the outside's metres, in the room's own frame: before the building's turn. */
export const toFacade = (x: number, y: number, z: number): [number, number, number] => [
  x / M,
  (y + FLOOR_Y) / M + FLOOR_UP,
  (z + WALL_T) / M,
];

/** A room point (world units) in the outside's metres. A direction there is the room's, turned by `VIEW_TURN` (`picture.ts`). */
export const toOutside = (x: number, y: number, z: number): [number, number, number] => {
  const [fx, fy, fz] = toFacade(x, y, z);
  return [fx * TURN_C - fz * TURN_S, fy, fx * TURN_S + fz * TURN_C];
};

/** How far a ground point lies in front of our facade's plane (m). Under 0 it is behind the plane, out of the window's sight. */
export const aheadOf = (x: number, z: number): number => x * TURN_S - z * TURN_C;

/**
 * Whether a footprint lies wholly behind our facade's plane. No eye in the room sees such a building: a line of sight through the window
 * goes out in front of the plane. It only casts its shadow into the view, so it is built plain (`towers/rings.ts`).
 */
export const behindUs = ({ x0, x1, z0, z1 }: gridTypes.Rect): boolean =>
  Math.max(aheadOf(x0, z0), aheadOf(x0, z1), aheadOf(x1, z0), aheadOf(x1, z1)) < 0;

/**
 * A block this far behind our facade's plane (m) is still built: the window does not see it, but its shadow falls into the view while the
 * sun is behind us. How far out the city is built (m): straight out, and to the sides of the view, where only a slanted eye looks.
 */
const BEHIND = 260,
  REACH_FAR = 4300,
  REACH_SIDE = 1400;

/** Whether block (i, j) of the grid is built: not our own block, not out of the window's sight, not past the city's edge. */
export function inCity(i: number, j: number): boolean {
  if (i === 0 && j === -1) {
    return false;
  }
  const b = blockRect(i, j),
    x = (b.x0 + b.x1) / 2,
    z = (b.z0 + b.z1) / 2,
    a = aheadOf(x, z),
    d = Math.hypot(x, z);
  if (a < -BEHIND) {
    return false;
  }
  // (the city is built far out where the view looks, and less far to its sides)
  const k = Math.min(1, Math.max(0, (a / Math.max(d, 1) - 0.2) / 0.4));
  return d <= REACH_SIDE + (REACH_FAR - REACH_SIDE) * k;
}
