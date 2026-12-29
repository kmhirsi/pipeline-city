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

/** The same for a machine that waits to be set up. */
const waitOf = (wait: NonNullable<Snapshot['swapWait']>): string => headOf(wait).replace('Swapping', 'Set up');

type Now = Pick<Snapshot, 'pendingSwaps' | 'swapWait' | 'startsIn' | 'inventory' | 'setUp'>;

/** Null: no part waits and the machine is not off for one. */
export function swapWords(
  { pendingSwaps, swapWait, startsIn, inventory, setUp }: Now,
  paused: boolean,
): SwapWords | null {
  if (startsIn !== undefined) {
    return {
      head: 'Changing parts',
      text: paused ? 'It starts by itself when the clock runs.' : 'It is off for a moment and starts by itself.',
      now: null,
    };
  }
  const [first, ...more] = pendingSwaps;
  if (swapWait === undefined || (first === undefined && setUp === undefined)) {
    return null;
  }
  if (setUp !== undefined) {
    return { head: waitOf(swapWait), text: 'One restart is planned.', now: costOf(swapWait) };
  }
  const part = inventory.find((i) => i.id === first?.invId)?.name,
    text =
      more.length > 0 || part === undefined
        ? `${counted(pendingSwaps.length, 'part')} ready`
        : `${shortName(part)} is ready`;
  return { head: headOf(swapWait), text: `${text}.`, now: costOf(swapWait) };
}
