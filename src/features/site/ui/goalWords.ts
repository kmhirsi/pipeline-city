// The last goal in words (`GoalCard.tsx`). Before the end the player reads what to do, and no number of how far it is. Pure.

import type { SnapPower } from '../sim/snapTypes';
import { fmtWatts } from './roomWords';

type Full = NonNullable<SnapPower['full']>;

const BEST = 'Your room is running at its best.';

const free = (power: SnapPower): string =>
  power.circuits
    .filter((c) => c.owned)
    .map((c) => `${fmtWatts(Math.max(0, c.continuousW - c.watts))} on the ${c.name.toLowerCase()}`)
    .join(' and ');

/** What the room does of all that the flat could do, in whole percent: 100 at the most. */
export const percentOf = (part: number): number => Math.min(100, Math.floor(part * 100));

/** After the end: the room against the best one, for who wants more. */
const challenge = (part: number): string =>
  percentOf(part) === 100
    ? 'Nobody can get more out of this flat than you do now.'
    : 'A flat full of the best machines, all at work, is 100 %. How far can you go?';

/** The next thing to do for the last goal: a circuit, a room that does more, some minutes more, or a steady income. */
export function goalState(power: SnapPower, full: Full): string {
  if (full.at !== null) {
    return challenge(full.part);
  }
  if (full.needs === 'hold') {
    return `${BEST} Keep it up.`;
  }
  if (full.needs === 'profit') {
    return `${BEST} Now each of the last ${full.goalMinutes} minutes must bring a profit: ${full.minutes} did so far.`;
  }
  return power.circuits.some((c) => !c.owned)
    ? 'One circuit is not enough for this. The wall circuit in the shop is the next step.'
    : `Add machines, fit better parts, and send them more clients. Power that is still free: ${free(power)}.`;
}
