// The change of parts of the machine in view, measured from every snapshot (partChange.ts).
import { signal } from '@preact/signals';
import { inView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { ChangeTracker } from './partChange';
import type * as changes from './partChange';

/** One for each machine: a change is measured on, when the player comes back to that machine. */
const trackers = new Map<number, ChangeTracker>();

/** The change of the machine in view to show now, or null. */
export const partChange = signal<changes.PartChange | null>(null);

let lastTick = 0;

/** Every snapshot goes in, from an effect. A game that starts or loads has another clock: what the old game did is no measure for it. */
export function feedChange(): void {
  const s = snapshot.value,
    id = inView.value;
  if (!s || s.baseTick < lastTick) {
    trackers.clear();
  }
  lastTick = s?.baseTick ?? 0;
  if (!s) {
    partChange.value = null;
    return;
  }
  const tracker = trackers.get(id) ?? new ChangeTracker();
  trackers.set(id, tracker);
  tracker.feed(s, id);
  // (a machine that cannot start has its warning there: a promise of a result would say that all is well)
  partChange.value = tracker.change?.after === null && s.phase === 'error' ? null : tracker.change;
}

/** The player has seen the result: the line goes. */
export function changeSeen(): void {
  trackers.get(inView.peek())?.clear();
  partChange.value = null;
}
