// What is missing until the room is full, in words (`GoalCard.tsx`). Pure.

import type { SnapPower } from '../sim/snapTypes';
import { fmtWatts } from './roomWords';

const free = (power: SnapPower): string =>
  power.circuits
    .filter((c) => c.owned)
    .map((c) => `${fmtWatts(Math.max(0, c.continuousW - c.watts))} on the ${c.name.toLowerCase()}`)
    .join(' and ');

/** The next thing to do for a full room: a circuit, more machines, or a steady income. */
export function goalState(power: SnapPower, full: NonNullable<SnapPower['full']>): string {
  if (full.at !== null) {
    return 'Your machines took all the power of the flat. The game goes on.';
  }
  if (power.circuits.some((c) => !c.owned)) {
    return 'One circuit cannot give this much. The wall circuit in the shop is the next step.';
  }
  if (full.meanW < full.goalW) {
    return `This is the mean of about 10 minutes. Add machines or give them more work: ${free(power)} is still free.`;
  }
  return `The power is there. Now each of the last ${full.goalMinutes} minutes must bring a profit: ${full.minutes} did so far.`;
}
