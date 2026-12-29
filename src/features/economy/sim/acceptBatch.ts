// Game feature: the rule that takes batch orders for the player (features/jobs/JOBS.md "Accept for me"). It never takes one that the machines would miss by the last run of
// its kind, and never a rush. The export is a `Game` method (see game.ts).

import { usd } from '@/core/sim/usd';
import { taskNeeds } from '../../jobs/sim/jobdex';
import type { Game } from '@/worker/game/game';
import { RULES_EVERY } from './acceptBook';
import type * as book from './acceptBook';
import { tell } from './acceptRules';
import { needsMet } from './levels';
import { ORDER } from './orders/config';
import type { OrderOffer } from './orders/offers';
import { bonusOf, entryOf, missingFor, openOffers } from './orders/terms';

/** How long the last job of a kind ran, ticks; null before the first. */
function lastRun(g: Game, kind: string): number | null {
  const last = g.jobLog.findLast((e) => e.type === kind && e.outcome === 'done');
  return last ? Math.max(1, last.finish - (last.ran ?? last.start)) : null;
}

/** The machines that get these jobs and can do them now. */
function ableFor(g: Game, o: OrderOffer): Game[] {
  const { entry, cls } = entryOf(o.kind),
    needs = taskNeeds(entry);
  return g.biz.serversFor(cls.id).filter((x) => x.powered && needsMet(needs, x.caps()).ok);
}

/** The jobs of the log that say how long a job waits now. */
const RECENT = 20;
/** The ticks that the order would take when its jobs wait as long as the last ones did: only a few of them are here at once (`ORDER.ahead`). */
function timeWith(g: Game, o: OrderOffer, run: number): number {
  const last = g.jobLog.filter((e) => e.outcome === 'done').slice(-RECENT),
    wait = last.reduce((sum, e) => sum + (e.ran ?? e.start) - e.arrival, 0) / Math.max(1, last.length);
  return (o.count * (wait + run)) / (ORDER.ahead * Math.max(1, ableFor(g, o).length));
}

/** How full the machines that get these jobs would be with the order, percent. */
function fullWith(g: Game, o: OrderOffer, run: number): number {
  let places = 0,
    busy = 0;
  for (const m of ableFor(g, o)) {
    const cores = m.machine.hardwareCores(),
      here = Math.min(cores, m.os ? m.osProgramSlots(m.os.spec) : 1);
    places += here;
    busy += Math.min(here, m.loadAvg * cores);
  }
  return places === 0 ? Infinity : (100 * (busy + (o.count * run) / o.duration)) / places;
}

/** Why the rule does not take this batch, or null. */
function whyNoBatch(g: Game, o: OrderOffer, { least, most }: book.AcceptRule): string | null {
  const missing = missingFor(g, o.kind),
    bonus = bonusOf(g, o),
    run = lastRun(g, o.kind);
  if (missing.length > 0) {
    return `it needs ${missing.join(' and ')}`;
  }
  if (bonus < least) {
    return `the bonus is ${usd(bonus)}, your least is ${usd(least)}`;
  }
  if (run === null) {
    return 'none of these jobs ran here yet, so its speed is not known';
  }
  const full = fullWith(g, o, run);
  if (full === Infinity) {
    return 'no machine that can do it is on';
  }
  if (full > most) {
    return `the machines would be ${Math.ceil(full)}% busy, your most is ${most}%`;
  }
  return timeWith(g, o, run) > o.duration ? 'jobs wait too long here now to end it in time' : null;
}

/** The rule for batches looks at the open offers; one order at a time. */
export function acceptBatch(this: Game): void {
  const { batch } = this.biz.accept.rules;
  if (!batch.on || this.orders.active || this.baseTick % RULES_EVERY !== 0) {
    return;
  }
  for (const o of openOffers(this).filter((x) => x.limit === null)) {
    const line = { rule: 'batch' as const, offer: o.id, client: o.client },
      why = whyNoBatch(this, o, batch);
    if (why !== null) {
      tell(this, { ...line, took: false, text: why });
      continue;
    }
    const bonus = bonusOf(this, o);
    if (this.acceptOrder(o.id, true).ok) {
      tell(this, { ...line, took: true, text: `${usd(bonus)} bonus` });
      return;
    }
  }
}
