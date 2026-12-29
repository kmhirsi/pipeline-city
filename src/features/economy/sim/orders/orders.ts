// Game feature: client orders (docs/MID_GAME.md). A client wants many jobs of one kind in a time, or a few that run fast. The player takes one order at a
// time or none. Its jobs come beside the ones of the other clients and pay as they do; the order adds a bonus when it is met. Every export is a `Game` method (see game.ts).

import { usd } from '@/core/sim/usd';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';
import type { JobOutcome } from '../../../jobs/sim/joblog';
import type { EndedOrder, Order } from './book';
import { ORDER } from './config';
import { sendNext } from './feed';
import type { OrdersSnap } from './snapTypes';
import { bonusOf, missingFor, openOffers, reward } from './terms';

/** Takes an offer: from now on its client sends jobs. `auto`: a rule of the player took it. */
export function acceptOrder(this: Game, id: string, auto = false): Result {
  if (this.orders.active) {
    return { ok: false, reason: 'one order at a time: finish or stop the one you have' };
  }
  const offer = openOffers(this).find((o) => o.id === id);
  if (!offer) {
    return { ok: false, reason: 'that offer is gone' };
  }
  const missing = missingFor(this, offer.kind);
  if (missing.length > 0) {
    return { ok: false, reason: `your PC needs ${missing.join(' and ')} for these jobs` };
  }
  const { until: _until, ...terms } = offer;
  this.orders.active = {
    ...terms,
    bonus: bonusOf(this, offer),
    startedAt: this.baseTick,
    endsAt: this.baseTick + offer.duration,
    seed: (this.biz.first.seed ^ Math.imul(this.baseTick + 1, 0x9e_37_79_b1)) >>> 0,
    sent: 0,
    keys: [],
    done: 0,
    ...(auto && { auto }),
  };
  this.orders.taken = id;
  this.note('contract', `${offer.client}: order accepted`);
  return { ok: true };
}

/** The player gives the order back: no bonus and no other cost. */
export function stopOrder(this: Game): Result {
  if (!this.orders.active) {
    return { ok: false, reason: 'no order to stop' };
  }
  endOrder(this, this.orders.active, 'stopped');
  return { ok: true };
}

const END_WORDS: Record<EndedOrder['how'], (o: Order) => string> = {
  met: (o) => `order met: ${usd(o.bonus)} bonus`,
  missed: (o) => `the time is over: ${o.done} of ${o.count}`,
  stopped: () => 'order stopped',
};

function endOrder(g: Game, o: Order, how: EndedOrder['how']): void {
  // The client takes back what no machine has begun. A job that is on a machine ends and pays as usual.
  for (const id of o.keys) {
    g.tray.take(id);
    g.offersQ.take(id);
  }
  g.orders.active = null;
  const { id, kind, client, count, done, bonus, limit } = o;
  g.orders.ended = [
    { id, kind, client, count, done, bonus, limit, how, tick: g.baseTick },
    ...g.orders.ended.slice(0, ORDER.ended - 1),
  ];
  if (how === 'met') {
    reward(g, kind, bonus);
    g.biz.accept.met ||= limit === null;
  }
  if (how === 'missed' && o.auto === true) {
    g.ruleFailed('batch', `${client}: ${END_WORDS.missed(o)}`);
  }
  g.note('contract', `${client}: ${END_WORDS[how](o)}`);
}

/** One base tick: the time runs out, or the client sends the next job when a machine is up and few of his jobs wait. */
export function orderTick(this: Game): void {
  const { active: o } = this.orders;
  if (!o) {
    this.acceptBatch();
    return;
  }
  if (this.baseTick >= o.endsAt) {
    endOrder(this, o, 'missed');
    return;
  }
  sendNext(this, o);
}

/** A finished job of a rush ran for longer than its client allows. */
const tooSlow = (g: Game, o: Order, k: Key): boolean =>
  o.limit !== null && Math.max(1, k.doneAt - g.ranOf(k)) > o.limit;

/** A job ended (the job log's hook): one of the order counts when it is done, and fast enough for a rush. */
export function orderJob(this: Game, k: Key, outcome: JobOutcome): void {
  const { active: o } = this.orders;
  if (o?.keys.includes(k.id) !== true) {
    return;
  }
  o.keys = o.keys.filter((id) => id !== k.id);
  if (outcome !== 'done' || tooSlow(this, o, k)) {
    return;
  }
  o.done++;
  if (o.done >= o.count) {
    endOrder(this, o, 'met');
  }
}

/** The factor of the price on this job's pay. The jobs of an order have the usual price, whatever the player asks of others, and a job too slow for a rush pays a part of it. */
export function priceOf(this: Game, k: Key): number {
  const { active: o } = this.orders;
  if (o?.keys.includes(k.id) !== true) {
    return this.trade.pay(k.cls);
  }
  return k.doneAt > 0 && tooSlow(this, o, k) ? ORDER.rush.slow : 1;
}

const offerSnap = (g: Game, o: ReturnType<typeof openOffers>[number]): OrdersSnap['offers'][number] => ({
  id: o.id,
  kind: o.kind,
  client: o.client,
  count: o.count,
  duration: o.duration,
  limit: o.limit,
  bonus: bonusOf(g, o),
  left: o.until - g.baseTick,
  missing: missingFor(g, o.kind),
});

/** The orders in the snapshot; undefined while the player has nothing to do with them. */
export function ordersSnap(this: Game): OrdersSnap | undefined {
  const { active, ended, taken } = this.orders;
  const offers = openOffers(this).map((o) => offerSnap(this, o));
  if (offers.length === 0 && !active && ended.length === 0) {
    return undefined;
  }
  return {
    offers,
    active: active && {
      id: active.id,
      kind: active.kind,
      client: active.client,
      count: active.count,
      duration: active.duration,
      limit: active.limit,
      bonus: active.bonus,
      done: active.done,
      left: active.endsAt - this.baseTick,
      keys: [...active.keys],
      missing: missingFor(this, active.kind),
      auto: active.auto === true,
    },
    ended: [...ended],
    known: taken !== null,
  };
}
