// The contracts and client orders that ended, as rows of the history. Pure: no DOM, no signals.

import { fmtMoney } from '@/core/ui/logic';
import type * as joblog from '@/features/jobs/sim/joblog';
import { nameOf } from '@/features/jobs/ui/window/names';
import type { OrdersSnap } from '../../sim/orders/snapTypes';

export interface EndedDeal {
  key: string;
  kind: string;
  title: string;
  good: boolean;
  how: string;
  /** What it brought; empty for an order that was not met. */
  pay: string;
  more: string;
  tick: number;
}

const HOW: Partial<Record<joblog.JobOutcome, string>> = { completed: 'Held', lost: 'Data lost' };
const ORDER = { met: 'Met', missed: 'Missed', stopped: 'Stopped' } as const;
const signed = (n: number): string => `${n < 0 ? '-' : ''}${fmtMoney(Math.abs(n))}`;

function dataRow(e: joblog.JobLogEntry): EndedDeal[] {
  const c = e.contract;
  return c
    ? [
        {
          key: `data-${e.id}`,
          kind: e.type,
          title: e.type === 'cloud.hot' ? 'Hot storage' : 'Cold archive',
          good: e.outcome === 'completed',
          how: HOW[e.outcome] ?? 'Breached',
          pay: signed(e.payout),
          more: `${c.client}. ${c.served} reads served, ${c.missed} missed, on ${c.drive}${c.mirrored ? ', mirrored' : ''}.`,
          tick: e.end,
        },
      ]
    : [];
}

const orderRow = (o: OrdersSnap['ended'][number]): EndedDeal => ({
  key: o.id,
  kind: o.kind,
  title: `${o.count} x ${nameOf(o.kind)}`,
  good: o.how === 'met',
  how: ORDER[o.how],
  pay: o.how === 'met' ? fmtMoney(o.bonus) : '',
  more: `${o.client}. ${o.done} of ${o.count} done.`,
  tick: o.tick,
});

/** The newest first. */
export const endedDeals = (log: readonly joblog.JobLogEntry[], orders?: OrdersSnap): EndedDeal[] =>
  [...log.flatMap((e) => dataRow(e)), ...(orders?.ended ?? []).map((o) => orderRow(o))].toSorted(
    (a, b) => b.tick - a.tick,
  );
