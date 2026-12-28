// The last goal of the game (SITE.md "The room is full"): machines that take all that the flat can give, and earn with it. No count of machines: any mix of PCs and
// racks gets there. Once it is reached, the business is as large as this room can hold.

import { profitOf } from '../../business/sim/ledger';
import type { Row } from '../../business/sim/types';
import type { SitePower } from './power';

/**
 * This much from both circuits together (W), as a mean. The wires may carry 3,680 W all day, and no player gets there: a server's two cords share its load between the
 * circuits, so one of them is full first, and the peaks need their part.
 */
export const FULL_W = 3000;
/** From this mean on the goal is in sight without a rack too. */
const IN_SIGHT_W = FULL_W / 2;
/** Is the goal in sight? The page shows the way to it from then on, and the save keeps the mean: a load must not take the player back to zero. */
export const isInSight = (meanW: number, racks: number): boolean => racks > 0 || meanW >= IN_SIGHT_W;
/** The last minutes of the accounts that must each have brought a profit. */
export const STEADY_MINUTES = 5;

/** The mean follows the load over this many ticks: one peak does not count, some minutes do. */
const TAU = 600;

/** How many of the last minutes in a row brought a profit, `STEADY_MINUTES` at the most. */
export function steadyMinutes(rows: readonly Row[]): number {
  const last = rows.slice(-STEADY_MINUTES).toReversed(),
    bad = last.findIndex((r) => profitOf(r) <= 0);
  return bad === -1 ? last.length : bad;
}

/** One tick with `watts` on the circuits and the accounts' `rows`. True at the tick that fills the room, once in a game. */
export function stepFull(
  power: SitePower,
  { watts, rows, tick }: { watts: number; rows: readonly Row[]; tick: number },
): boolean {
  power.meanW += (watts - power.meanW) / TAU;
  if (power.fullAt !== null || power.meanW < FULL_W || steadyMinutes(rows) < STEADY_MINUTES) {
    return false;
  }
  power.fullAt = tick;
  return true;
}
