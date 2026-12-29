// The changes that wait for the job at work, in the save (SAVE.md "Changes that wait"): the parts, and how the drives and the OS are set up with them.

import { isSetUp } from '../../features/os/sim/setupOrder';
import type * as orders from '../../features/os/sim/setupOrder';
import type { Game } from './game';
import { isObj } from './saveGuards';

interface SavedWaiting {
  parts?: { invId: string; slotId: string; plug?: boolean }[];
  setUp?: orders.SetUpOrder;
}

export interface Waits {
  /** The changes that wait for the job at work (SAVE.md "Changes that wait"). Optional and additive, no version bump: absent means none. */
  waiting?: SavedWaiting;
}

/** What waits on this machine; nothing when nothing does. */
export function savedWaiting({ pendingSwaps, setUpWaits }: Game): Waits {
  return pendingSwaps.length === 0 && setUpWaits === null
    ? {}
    : {
        waiting: {
          ...(pendingSwaps.length > 0 && { parts: structuredClone(pendingSwaps) }),
          ...(setUpWaits && { setUp: structuredClone(setUpWaits) }),
        },
      };
}

const isPart = (p: unknown): boolean =>
  isObj(p) &&
  typeof p['invId'] === 'string' &&
  typeof p['slotId'] === 'string' &&
  (p['plug'] === undefined || typeof p['plug'] === 'boolean');

export function checkWaiting(waiting: unknown): void {
  if (waiting === undefined) {
    return;
  }
  const parts = isObj(waiting) ? (waiting['parts'] ?? []) : null;
  if (
    !isObj(waiting) ||
    !Array.isArray(parts) ||
    !parts.every((p) => isPart(p)) ||
    (waiting['setUp'] !== undefined && !isSetUp(waiting['setUp']))
  ) {
    throw new Error('save: "waiting" must be the parts and the set-up that wait');
  }
}

/** The machine loads off, so all of it is done at the first tick. A part that is not there any more is left out then. */
export function restoreWaiting(g: Game, { waiting }: Waits): void {
  g.pendingSwaps = structuredClone(waiting?.parts ?? []);
  g.setUpWaits = waiting?.setUp ? structuredClone(waiting.setUp) : null;
}
