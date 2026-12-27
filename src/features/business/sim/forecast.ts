// What a campaign should bring, from the numbers on the screen: the requests it adds over its life, what the PC can take of them, and the money.
// It is an estimate at today's market; the screens call it "should".

import { CAMPAIGN } from './config';
import type { Forecast, MarketSnap, TypeSnap } from './snapTypes';

/** The minutes at full effect that a campaign of `minutes` amounts to: it builds up, and fades after its end. */
export const fullMinutes = (minutes: number): number => {
  const built = 1 - Math.exp(-minutes / CAMPAIGN.build);
  return minutes - CAMPAIGN.build * built + CAMPAIGN.fade * built;
};

/** The requests of a type the PC could take on top of its work now. */
export const roomFor = (t: TypeSnap, busy: number): number | null =>
  t.jobMinutes === null ? null : Math.max(0, 1 - busy) / t.jobMinutes;

function verdictOf(t: TypeSnap, runs: number, room: number | null): Forecast['verdict'] {
  if (t.can <= 0) {
    return 'cannot';
  }
  if (room === null) {
    return 'unknown';
  }
  if (room >= runs) {
    return 'fits';
  }
  return room < runs * 0.15 ? 'full' : 'part';
}

/** The pay of the jobs; not known without a known pay, unless there are none. */
function incomeOf(jobs: number, pay: number | null): number | null {
  if (jobs === 0) {
    return 0;
  }
  return pay === null ? null : jobs * pay;
}

/** What a request of the other types is to the shop on average: its pay and its PC time. */
function otherWork(m: MarketSnap, type: TypeSnap): { pay: number; minutes: number } {
  const others = m.types.filter((t) => t.id !== type.id && t.here);
  const mean = (of: (t: TypeSnap) => number): number =>
    others.reduce((n, t) => n + t.requests * t.can * of(t), 0) /
    Math.max(
      1e-6,
      others.reduce((n, t) => n + t.requests, 0),
    );
  return { pay: mean((t) => t.pay ?? 0), minutes: mean((t) => t.jobMinutes ?? 0) };
}

export function forecast(
  m: MarketSnap,
  busy: number,
  pick: { type: TypeSnap; budget: number; length: number },
): Forecast {
  const { type } = pick;
  const budget = m.budgets[pick.budget] ?? 1;
  const minutes = CAMPAIGN.lengths[pick.length] ?? 0;
  const adds = type.adds[pick.budget] ?? 0;
  const takes = type.takes[pick.budget] ?? 0;
  const other = otherWork(m, type);
  const runs = adds * type.can;
  const room = roomFor(type, busy - takes * other.minutes);
  const served = room === null ? runs : Math.min(runs, room);
  const income = incomeOf(served, type.pay);
  return {
    budget,
    adds,
    takes,
    served,
    room,
    cost: budget * minutes,
    income: income === null ? null : (income - takes * other.pay) * fullMinutes(minutes),
    verdict: verdictOf(type, runs, room),
  };
}
