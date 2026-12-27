// The last goal of the game (SITE.md "The room is full"): machines that take all that the flat can give, day and night. Once it is reached, the business is as large as
// this room can hold.

import type { SitePower } from './power';

/**
 * This much from both circuits together (W), as a mean. The wires may carry 3,680 W all day, and no player gets there: a server's two cords share its load between the
 * circuits, so one of them is full first, and the peaks need their part.
 */
export const FULL_W = 3000;

/** The mean follows the load over this many ticks: one peak does not count, some minutes do. */
const TAU = 600;

/** One tick with `watts` on the circuits. True at the tick that fills the room, once in a game. */
export function stepFull(power: SitePower, watts: number, tick: number): boolean {
  power.meanW += (watts - power.meanW) / TAU;
  if (power.fullAt !== null || power.meanW < FULL_W) {
    return false;
  }
  power.fullAt = tick;
  return true;
}
