// Pure logic of the client orders' cards and toasts (docs/MID_GAME.md): what an order asks, how the player's PC did with such a job last, and what is new.
// No DOM, no signals.

import type { Snapshot } from '@/worker/game/types';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import type { Hint } from '@/core/ui/logicHints';
import { dexEntry } from '@/features/jobs/sim/jobdex';
import * as joblog from '@/features/jobs/sim/joblog';
import type { OrderOfferSnap, OrderSnap, OrdersSnap } from '../../sim/orders/snapTypes';

type Seen = Pick<Snapshot, 'jobLog' | 'dex'>;

interface Fact {
  icon: 'clock' | 'dollar' | 'cpu' | 'stats';
  text: string;
  title: string;
  /** The last job of this kind ran for longer than the client allows. */
  risk?: true;
}

/** The last run of a kind on the player's own PCs: its time, and what held it up. Null before the first. */
interface LastRun {
  ticks: number;
  tag: string | null;
  hint: string;
}

const nameOf = (kind: string): string => dexEntry(kind)?.name ?? kind;

/** The run alone, as a job that nobody waited for: the reading then speaks of the PC and not of the queue. */
function runOf(e: joblog.JobLogEntry): LastRun {
  const start = e.ran ?? e.start;
  const { tag, hint } = joblog.verdictOf({ ...e, arrival: start, start, ran: start, end: e.finish });
  return { ticks: Math.max(1, e.finish - start), tag, hint };
}

export function lastRun(kind: string, s: Seen): LastRun | null {
  const last = s.jobLog?.findLast((e) => e.type === kind && e.outcome === 'done');
  return last ? runOf(last) : null;
}

function lastFact(o: { kind: string; limit: number | null }, s: Seen): Fact {
  const last = lastRun(o.kind, s);
  if (!last) {
    return { icon: 'stats', text: 'You have not run one lately', title: 'Your last job of this kind shows here' };
  }
  const slow = o.limit !== null && last.ticks > o.limit;
  return {
    icon: 'stats',
    text: `Your last ran ${fmtTicks(last.ticks)}${last.tag === null ? '' : `: ${last.tag}`}`,
    title: last.hint,
    ...(slow && { risk: true as const }),
  };
}

const limitFact = (limit: number): Fact => ({
  icon: 'cpu',
  text: `each must run in ${fmtTicks(limit)}`,
  title: 'The time on the CPU, without the wait. A job over the limit pays half and does not count.',
});

const bonusFact = (bonus: number): Fact => ({
  icon: 'dollar',
  text: `${fmtMoney(bonus)} bonus`,
  title: 'On top of the pay for each job. The client also speaks well of you to others of his type.',
});

export interface OrderView {
  title: string;
  client: string;
  tag: { label: string; hint: string };
  facts: Fact[];
}

const RUSH = { label: 'Rush', hint: 'Few jobs, and each must run fast: make the PC quicker at this kind of work.' };
const BATCH = { label: 'Batch', hint: 'Many jobs in a time: make room for them among your other clients.' };

export function orderOfferView(o: OrderOfferSnap, s: Seen): OrderView & { why: string | null; expires: string } {
  return {
    title: `${o.count} x ${nameOf(o.kind)}`,
    client: o.client,
    tag: o.limit === null ? BATCH : RUSH,
    facts: [
      { icon: 'clock', text: `in ${fmtTicks(o.duration)}`, title: 'The time you have once you accept' },
      ...(o.limit === null ? [] : [limitFact(o.limit)]),
      bonusFact(o.bonus),
      lastFact(o, s),
    ],
    why: o.missing.length > 0 ? `Needs ${o.missing.join(' and ')}` : null,
    expires: `goes away in ${fmtTicks(o.left)}`,
  };
}

export function orderView(o: OrderSnap, s: Seen): OrderView & { progress: number; count: string } {
  // On time: about as much of the work is done as of the time is gone (two jobs may be on the machine).
  const due = o.count * (1 - o.left / o.duration);
  const late = o.done + 2 < due;
  return {
    title: `${o.count} x ${nameOf(o.kind)}`,
    client: o.client,
    tag: o.limit === null ? BATCH : RUSH,
    facts: [
      {
        icon: 'clock',
        text: `${fmtTicks(o.left)} left`,
        title: late ? 'You are behind: at this pace the time ends first' : 'You are on time',
        ...(late && { risk: true as const }),
      },
      ...(o.limit === null ? [] : [limitFact(o.limit)]),
      bonusFact(o.bonus),
      lastFact(o, s),
    ],
    progress: o.done / o.count,
    count: `${o.done} of ${o.count}`,
  };
}

const ENDED = {
  met: { label: 'Met', tone: 'compute' },
  missed: { label: 'Missed', tone: 'lost' },
  stopped: { label: 'Stopped', tone: 'none' },
} as const;

type Ended = OrdersSnap['ended'][number];

export const endedView = (
  o: Ended,
): { label: string; tone: string; title: string; detail: string; pay: string | null } => ({
  ...ENDED[o.how],
  title: `${o.client} (${o.limit === null ? 'batch' : 'rush'})`,
  detail: `${o.done} of ${o.count} x ${nameOf(o.kind)}`,
  pay: o.how === 'met' ? fmtMoney(o.bonus) : null,
});

/** What a toast says between two snapshots: the order ended, or new offers came for a player who takes orders and has none. Null: nothing. */
export function orderNews(before: OrdersSnap, now: OrdersSnap): Hint | null {
  const [end] = now.ended;
  if (end && end.id !== before.ended[0]?.id && end.how !== 'stopped') {
    const jobs = `${end.done} of ${end.count} x ${nameOf(end.kind)}`;
    return end.how === 'met'
      ? { id: `order:${end.id}`, text: `Order met. ${end.client} adds ${fmtMoney(end.bonus)}.`, jobs: true, good: true }
      : { id: `order:${end.id}`, text: `The time for ${end.client} is over: ${jobs}. No bonus.`, jobs: true };
  }
  const [offer] = now.offers;
  if (offer && now.known && !now.active && !before.offers.some((o) => o.id === offer.id) && before.offers.length > 0) {
    return { id: `offers:${offer.id}`, text: 'Two new client orders are in the job log.', jobs: true, good: true };
  }
  return null;
}
