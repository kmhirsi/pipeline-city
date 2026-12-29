// How the player's PC did with a kind of job last, and what is new with the client orders (docs/MID_GAME.md). The cards are in ../contracts/offers.ts.
// No DOM, no signals.

import type { Snapshot } from '@/worker/game/types';
import { fmtMoney } from '@/core/ui/logic';
import type { Hint } from '@/core/ui/logicHints';
import { nameOf } from '@/features/jobs/ui/window/names';
import type { OrdersSnap } from '../../sim/orders/snapTypes';

export type Seen = Pick<Snapshot, 'jobLog'>;

/** The toast leads to the Contracts page of the Jobs window. */
const HERE = { jobs: true, deals: true } as const;

/** How long the last job of a kind ran on the player's own machines, without its wait. Null before the first. */
export function lastRun(kind: string, s: Seen): number | null {
  const last = s.jobLog?.findLast((e) => e.type === kind && e.outcome === 'done');
  return last ? Math.max(1, last.finish - (last.ran ?? last.start)) : null;
}

/** What a toast says between two snapshots: the order ended, or new offers came for a player who takes orders and has none. Null: nothing. */
export function orderNews(before: OrdersSnap, now: OrdersSnap): Hint | null {
  const [end] = now.ended;
  if (end && end.id !== before.ended[0]?.id && end.how !== 'stopped') {
    const jobs = `${end.done} of ${end.count} x ${nameOf(end.kind)}`;
    return end.how === 'met'
      ? { id: `order:${end.id}`, text: `Order met. ${end.client} adds ${fmtMoney(end.bonus)}.`, ...HERE, good: true }
      : { id: `order:${end.id}`, text: `The time for ${end.client} is over: ${jobs}. No bonus.`, ...HERE };
  }
  const [offer] = now.offers;
  if (offer && now.known && !now.active && !before.offers.some((o) => o.id === offer.id) && before.offers.length > 0) {
    return { id: `offers:${offer.id}`, text: 'Two new client orders are in the Jobs window.', ...HERE, good: true };
  }
  return null;
}
