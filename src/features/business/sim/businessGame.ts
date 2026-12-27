// Game feature: the business side. The narrow hooks between `Game` and its `Business` object: the tick, the jobs that end, what is bought and
// the player's commands. Every export is a `Game` method (see game.ts).

import { demandRate } from '../../economy/sim/economy';
import { levelDemandMul, levelPayMul, MAX_LEVEL } from '../../economy/sim/levels';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import type { JobEnd, Shop } from './business';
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
  const watts = this.wattTicks - (this.business.wattSeen ?? this.wattTicks);
  this.business.wattSeen = this.wattTicks;
  return {
    tick: this.baseTick,
    open: this.sandbox ? MAX_LEVEL : this.level,
    level: this.level,
    levelPay: levelPayMul(this.level),
    reputation: this.reputation(),
    mix,
    flow:
      demandRate(this.cfg, 1, levelDemandMul(this.level)) * MINUTE * (this.usbFallback() ? this.cfg.usbFallbackMul : 1),
    money: this.money,
    power: this.billActive() ? (watts / 3600) * this.cfg.powerRatePerWh : 0,
    net: INTERNET_FEE[this.ispTier] ?? 0,
  };
}

/** One base tick: the PC's work time, and every few ticks a step of the market and the accounts. */
export function businessTick(this: Game, busy: boolean): void {
  if (this.baseTick % STEP_TICKS === 0 && this.progress.poweredOn) {
    const { take, notes } = this.business.step(this.shopNow());
    if (!this.sandbox) {
      this.money -= take;
    }
    for (const text of notes) {
      this.note('business', text);
    }
  }
  this.business.tick({ tick: this.baseTick, levelPay: levelPayMul(this.level) }, busy);
}

/** A request ended (the job log's hook), or was lost to a full queue: it feeds the accounts and the reputation with its type. */
export function businessJob(
  this: Game,
  k: Pick<Key, 'cls' | 'arrival' | 'deadline'> & Partial<Pick<Key, 'retired'>>,
  how: { end: JobEnd['end']; pay?: number; late?: boolean },
): void {
  if (k.retired === true && how.end !== 'done') {
    return; // its client went online: nobody is let down
  }
  const cls = k.cls ?? 'cli';
  const pay = how.pay ?? 0;
  const limit = Math.max(1, k.deadline - k.arrival);
  const used = (this.baseTick - k.arrival) / limit;
  this.business.jobEnded({ cls, end: how.end, used, late: how.late ?? false, pay, base: pay / this.business.pay(cls) });
}

/** A part was bought, or sold (a negative price). */
export function businessBuy(this: Game, name: string, price: number): void {
  this.business.bought({ name, price }, { tick: this.baseTick, levelPay: levelPayMul(this.level) });
}

/** Puts the business of a save back. */
export function businessRestore(this: Game, saved: SavedBusiness | undefined): void {
  restoreBusiness(this.business, saved);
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
  this.business.s.types[type].price = price;
  this.business.view = null;
  return { ok: true };
}

/** Starts a campaign for a type of client, or changes the one that runs for it. */
export function promote(this: Game, order: Omit<Order, 'type'> & { type: string }): Answer {
  const no = closed(this, order.type);
  if (no !== null || !isType(order.type)) {
    return { ok: false, reason: no ?? 'no such clients' };
  }
  const { business } = this;
  const shop = business.shop ?? this.shopNow();
  business.view = null;
  const now = { tick: this.baseTick, norm: business.norm(shop), money: this.money };
  return startCampaign(business.s, { ...order, type: order.type }, now);
}

export function stopPromotion(this: Game, id: number): Answer {
  this.business.view = null;
  return stopCampaign(this.business.s, id, this.baseTick);
}
