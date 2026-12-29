// What the game says while a part waits for the machine, and while the machine is off for the change (docs/UI.md "Parts that wait"). Pure.
import { shortName } from '@/features/economy/ui/shop/pickerText';
import type { Snapshot } from '@/worker/game/game';

export interface SwapWords {
  head: string;
  text: string;
  /** What "Swap now" costs, as the end of its sentence; null: the change is under way, and there is nothing to press. */
  now: string | null;
}

const counted = (n: number, one: string): string => (n === 1 ? one : `${n} ${one}s`);

/** What starts over when the machine goes off in the middle of its work. */
function costOf({ jobs, writes }: NonNullable<Snapshot['swapWait']>): string {
  const [first, ...more] = jobs;
  if (first === undefined) {
    return writes ? 'the drive is checked at the start' : 'no work is lost';
  }
  return more.length === 0 ? `${first} starts over` : `${counted(jobs.length, 'job')} start over`;
}

function headOf({ jobs, writes }: NonNullable<Snapshot['swapWait']>): string {
  if (jobs.length > 1) {
    return `Swapping after these ${jobs.length} jobs`;
  }
  if (jobs.length === 1) {
    return 'Swapping after this job';
  }
  return writes ? 'Swapping after this write' : 'Swapping next';
}

/** The one change that waits. */
function lone({ side }: Snapshot['pendingSwaps'][number], part: string | undefined): string {
  if (side !== undefined) {
    return `The radiator moves to the ${side}`;
  }
  return part === undefined ? 'The part is ready' : `${shortName(part)} is ready`;
}

type Now = Pick<Snapshot, 'pendingSwaps' | 'swapWait' | 'startsIn' | 'inventory'>;

/** Null: no part waits and the machine is not off for one. */
export function swapWords({ pendingSwaps, swapWait, startsIn, inventory }: Now, paused: boolean): SwapWords | null {
  if (startsIn !== undefined) {
    return {
      head: 'Changing parts',
      text: paused ? 'It starts by itself when the clock runs.' : 'It is off for a moment and starts by itself.',
      now: null,
    };
  }
  const [first, ...more] = pendingSwaps;
  if (first === undefined || swapWait === undefined) {
    return null;
  }
  const part = inventory.find((i) => i.id === first.invId)?.name,
    text = more.length > 0 ? `${pendingSwaps.length} changes wait for one restart` : lone(first, part);
  return { head: headOf(swapWait), text: `${text}.`, now: costOf(swapWait) };
}
