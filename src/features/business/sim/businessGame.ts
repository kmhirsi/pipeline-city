// Game feature: the business side. The narrow hooks between `Game` and its `Trade` object: the tick, the jobs that end, what is bought and
// the player's commands. Every export is a `Game` method (see game.ts).

import { levelPayMul, MAX_LEVEL } from '../../economy/sim/levels';
import { arrivalRate } from '../../economy/sim/ownMachine';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import type { JobEnd, Shop } from './trade';
import { restoreBusiness } from './businessSave';
import { startCampaign, stopCampaign } from './campaigns';
import { eachType, TYPE_IDS, typeLevel, typeOfClass } from './clientTypes';
import { INTERNET_FEE, MINUTE, PRICE_LEVELS, STEP_TICKS, UNLOCK } from './config';
import type { Answer, ClientType, Order, PriceLevel, SavedBusiness } from './types';

export { businessSnap } from './businessSnap';

/** What the business needs to know of the game now. The sandbox has every screen open, at the level it is pinned to. */
export function shopNow(this: Game): Shop {
  const mix = eachType(() => 0);
  for (const [c, w] of this.arrivalMix()) {
    mix[typeOfClass(c.id)] += w;
  }
  const metered = this.biz.machines.reduce((n, g) => n + g.wattTicks, this.biz.site.climate.wattTicks); // what the bill counts
  const watts = metered - (this.trade.wattSeen ?? metered);
  this.trade.wattSeen = metered;
  return {
    tick: this.baseTick,
    open: this.sandbox ? MAX_LEVEL : this.level,
    level: this.level,
    levelPay: levelPayMul(this.level),
    reputation: this.reputation(),
    mix,
    flow: arrivalRate(this, 1) * MINUTE * (this.usbFallback() ? this.cfg.usbFallbackMul : 1),
    money: this.money,
    power: this.billActive() ? (watts / 3600) * this.cfg.powerRatePerWh : 0,
    net: INTERNET_FEE[this.ispTier] ?? 0,
  };
}

/** One base tick: the PC's work time, and every few ticks a step of the market and the accounts. */
export function tradeTick(this: Game): void {
  if (this.baseTick % STEP_TICKS === 0 && this.progress.poweredOn) {
    const { take, notes } = this.trade.step(this.shopNow());
    if (!this.sandbox) {
      this.money -= take;
    }
    for (const text of notes) {
      this.note('business', text);
    }
  }
  this.trade.tick({ tick: this.baseTick, levelPay: levelPayMul(this.level) });
}

/** A request ended (the job log's hook), or was lost to a full queue: it feeds the accounts and the reputation with its type. */
export function tradeJob(
  this: Game,
  k: Pick<Key, 'cls' | 'arrival' | 'deadline'> & Partial<Pick<Key, 'retired'>>,
  how: Pick<JobEnd, 'end'> &
    Partial<Pick<JobEnd, 'pay' | 'late' | 'waited' | 'ran'>> & { price?: number; usual?: number; payMul?: number },
): void {
  if (k.retired === true && how.end !== 'done') {
    return; // its client went online: nobody is let down
  }
  const cls = k.cls ?? 'cli';
  const pay = how.pay ?? 0;
  const limit = Math.max(1, k.deadline - k.arrival);
  const used = (this.baseTick - k.arrival) / limit;
  const ticks = Math.max(1, how.usual ?? 0);
  this.trade.jobEnded({
    cls,
    end: how.end,
    used,
    late: how.late ?? false,
    pay,
    base: pay / (how.price ?? 1),
    waited: how.waited ?? 0,
    ran: how.ran ?? 0,
    usual: { ticks, pay: this.cfg.payPerTick * ticks * (how.payMul ?? 1) * levelPayMul(this.level) },
  });
}

/** A part was bought, or sold (a negative price). */
export function tradeBuy(this: Game, name: string, price: number): void {
  this.trade.bought({ name, price }, { tick: this.baseTick, levelPay: levelPayMul(this.level) });
}

/** Puts the business of a save back. */
export function tradeRestore(this: Game, saved: SavedBusiness | undefined): void {
  restoreBusiness(this.trade, saved);
}

const isType = (x: string): x is ClientType => TYPE_IDS.some((t) => t === x);
const isPrice = (x: string): x is PriceLevel => PRICE_LEVELS.some((p) => p === x);

/** Why the player cannot trade with a type of client yet, or null. */
function closed(g: Game, type: string): string | null {
  const open = g.sandbox ? MAX_LEVEL : g.level;
  if (open < UNLOCK.marketing) {
    return `marketing opens at level ${UNLOCK.marketing}`;
  }
  if (!isType(type)) {
    return `no clients called "${type}"`;
  }
  return typeLevel(type) > g.level ? `these clients come from level ${typeLevel(type)}` : null;
}

/** The player's price for a type of client: it is on the next delivery, and the clients learn of it over some minutes. */
export function setPrice(this: Game, type: string, price: string): Answer {
  const no = closed(this, type);
  if (no !== null || !isType(type) || !isPrice(price)) {
    return { ok: false, reason: no ?? `no price called "${price}"` };
  }
  this.trade.s.types[type].price = price;
  this.trade.changed();
  return { ok: true };
}

/** Starts a campaign for a type of client, or changes the one that runs for it. */
export function promote(this: Game, order: Omit<Order, 'type'> & { type: string }): Answer {
  const no = closed(this, order.type);
  if (no !== null || !isType(order.type)) {
    return { ok: false, reason: no ?? 'no such clients' };
  }
  const { trade } = this;
  const shop = trade.shop ?? this.shopNow();
  trade.changed();
  const now = { tick: this.baseTick, norm: trade.norm(shop), money: this.money, pay: levelPayMul(this.level) };
  return startCampaign(trade.s, { ...order, type: order.type }, now);
}

export function stopPromotion(this: Game, id: number): Answer {
  this.trade.changed();
  return stopCampaign(this.trade.s, id, this.baseTick);
}
