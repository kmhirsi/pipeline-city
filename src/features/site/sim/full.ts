// The last goal of the game (SITE.md "The last goal"): the room does a good part of what a flat full of the best machines could do (`output.ts`), for some minutes, and
// earns with it. No count of machines and no watts: any mix of PCs and racks gets there, and a better machine counts for more. It is reached once in a game.

import { profitOf } from '../../business/sim/ledger';
import type { Row } from '../../business/sim/types';
import type { SitePower } from './power';

/** The part of the best flat that wins. The simulated players get there soon after their income jumps, with 9 to 11 machines (PROGRESSION.md). */
export const GOAL_PART = 0.25;
/** It stays that good for this long (ticks: 10 minutes of the laptop's clock). A dip to `KEEP` of the goal does not start the time again. */
const HOLD = 600;
const KEEP = 0.9;
/** The last minutes of the accounts that must each have brought a profit. */
export const STEADY_MINUTES = 5;

/** The mean follows the jobs over this many ticks: one big job does not count, some minutes do. */
const TAU = 600;

/** Is the goal in sight? The save keeps the way to it from then on: a load must not take the player back to zero. */
export const isInSight = (part: number, racks: number): boolean => racks > 0 || part >= GOAL_PART / 2;

/** How many of the last minutes in a row brought a profit, `STEADY_MINUTES` at the most. */
export function steadyMinutes(rows: readonly Row[]): number {
  const last = rows.slice(-STEADY_MINUTES).toReversed(),
    bad = last.findIndex((r) => profitOf(r) <= 0);
  return bad === -1 ? last.length : bad;
}

/** What the goal still needs: a room that does more, some minutes more of the same, or a profit in each of the last minutes. */
export type GoalNeeds = 'more' | 'hold' | 'profit';
export const goalNeeds = ({ held }: Pick<SitePower, 'held'>): GoalNeeds => {
  if (held === 0) {
    return 'more';
  }
  return held < HOLD ? 'hold' : 'profit';
};

/** One tick: what the machines delivered goes into the mean. `goal`: the game has this goal, and `rows` are its accounts. True at the tick that reaches it, once. */
export function stepFull(
  power: SitePower,
  { goal, rows, tick }: { goal: boolean; rows: readonly Row[]; tick: number },
): boolean {
  power.part += (power.delivered - power.part) / TAU;
  power.delivered = 0;
  if (!goal || power.fullAt !== null) {
    return false;
  }
  if (power.part >= GOAL_PART) {
    power.held++;
  } else if (power.held > 0) {
    power.held = power.part >= GOAL_PART * KEEP ? power.held + 1 : 0;
  }
  if (power.held < HOLD || steadyMinutes(rows) < STEADY_MINUTES) {
    return false;
  }
  power.fullAt = tick;
  power.held = 0;
  return true;
}
