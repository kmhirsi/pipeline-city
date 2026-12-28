// What the Room power window says of a battery supply (SITE.md "The battery supply"). Pure: the snapshot in, words out.
import { fmtTicks } from '@/core/ui/logic';
import { rackName } from '@/worker/game/site/racks';
import type { SnapBattery } from '../sim/snapTypes';
import { nameOfOutlet } from '../sim/circuits';
import { fmtWatts } from './roomWords';
import type * as words from './roomWords';

/** Under this many ticks its cells are nearly empty. */
const LOW_TICKS = 180;

export const batteryName = (b: Pick<SnapBattery, 'rack'>): string => `Battery supply, ${rackName(b.rack)}`;

const circuitOf = (b: SnapBattery): string => nameOfOutlet(b.circuit).toLowerCase();

/** On its circuit, with all well or not. */
function lineState(b: SnapBattery): words.State {
  if (b.watts > b.maxW) {
    return {
      tone: 'warn',
      word: 'Too much on it',
      say: `Its cells carry ${fmtWatts(b.maxW)} at the most. If the ${circuitOf(b)} goes dark, all that hangs on it is off at once.`,
    };
  }
  if (b.worn) {
    return { tone: 'warn', word: 'Worn out', say: 'Its cells hold much less than new ones. Sell it and buy another.' };
  }
  if (b.mode === 'charging') {
    return { tone: 'ok', word: 'Charging', say: `It fills its cells from the ${circuitOf(b)}.` };
  }
  return { tone: 'ok', word: 'Ready', say: `If the ${circuitOf(b)} goes dark, it carries this load.` };
}

export function batteryState(b: SnapBattery): words.State {
  if (b.mode === 'off') {
    const why = b.charge > 0 ? 'It let go' : 'Its cells are empty';
    return { tone: 'bad', word: 'Dark', say: `${why}, and the ${circuitOf(b)} is dark. What hangs on it is off.` };
  }
  if (b.mode === 'battery') {
    const word = b.leftIn === null ? 'On battery' : `${fmtTicks(b.leftIn)} left`;
    return { tone: 'bad', word, say: `The ${circuitOf(b)} is dark: its cells carry the load.` };
  }
  return lineState(b);
}

/** The word in the top bar, which does not say what it is about. */
const shortWord = (b: SnapBattery): string =>
  b.mode === 'off' ? 'Battery dark' : `Battery ${fmtTicks(b.leftIn ?? 0)}`;

/** The worst of the battery supplies, for the top bar: only what cannot wait. */
export function batteryTrouble(batteries: readonly SnapBattery[]): words.State | null {
  const dark = batteries.find((b) => b.loads.length > 0 && batteryState(b).tone === 'bad');
  return dark ? { ...batteryState(dark), word: shortWord(dark) } : null;
}

export function batteryAlerts(b: SnapBattery): words.Alert[] {
  if (b.loads.length === 0) {
    return [];
  }
  const name = `battery supply of the ${rackName(b.rack)}`;
  if (b.mode === 'off') {
    return [{ id: `room:battery-off:${b.rack}`, text: `The ${name} let go. What hangs on it is off.`, always: true }];
  }
  if (b.mode !== 'battery') {
    return [];
  }
  const left = b.leftIn ?? Infinity;
  return left <= LOW_TICKS
    ? [{ id: `room:battery-low:${b.rack}`, text: `The ${name} is nearly empty: ${fmtTicks(left)} left.`, always: true }]
    : [
        {
          id: `room:battery:${b.rack}`,
          text: `The ${circuitOf(b)} is dark. The ${name} carries ${fmtWatts(b.watts)} for ${fmtTicks(b.leftIn ?? 0)}.`,
          always: true,
        },
      ];
}
