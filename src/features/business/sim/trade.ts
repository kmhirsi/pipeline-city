// The business side of a game: the `Trade` object that the shared `Business` of the machines holds. It holds the state (plain data, saved as it is), its own random stream, and the
// numbers the arrivals and the pay read. It never reads the game: `businessGame.ts` tells it what it needs (`Shop`).

import type { Prng } from '@/core/sim/prng';
import { TYPE_IDS, typeOfClass } from './clientTypes';
import * as campaigns from './campaigns';
import { MINUTE, NORM, PRICES, REP, STEP_TICKS, UNLOCK } from './config';
import type { BusinessSnap, Forecaster } from './snapTypes';
import { addPurchase, closeMinute, meanIncome } from './ledger';
import * as market from './market';
import { landNews, planNews, rivalsAnswer } from './news';
import { newBusinessRng, newState } from './state';
import type { BusinessState, ClientType, PerType } from './types';

/** What the business needs to know of the game at a step. */
export interface Shop {
  tick: number;
  /** The level that opens the screens (the sandbox has them all). */
  open: number;
  /** The level that decides which clients exist, and its pay factor. */
  level: number;
  levelPay: number;
  reputation: number;
  /** The weight of each type in the arrivals without the market, and the requests a minute at reputation 1. */
  mix: PerType;
  flow: number;
  money: number;
  /** What the wall's power cost since the last step, and the internet plan's price a minute. */
  power: number;
  net: number;
}

/** How a request ended. `used` is the part of its time limit it took; `base` is its pay at a normal price. */
export interface JobEnd {
  cls: string;
  end: keyof typeof REP.step;
  used: number;
  late: boolean;
  pay: number;
  base: number;
  /** Ticks from its arrival, as the reputation counts them, and the ones that it ran. */
  waited: number;
  ran: number;
  /** The ticks and the pay that the almanac has for it, at a normal price. */
  usual: { ticks: number; pay: number };
}

/** What a job is taken to pay at level 1 until the first one is delivered: about 30 ticks of work. */
const FIRST_PAY = 6;

/** The least that a new job counts in the means of its type, the power that its wait counts with, and what a minute leaves of the times in `pace`. */
const LEARN = 0.05;
const WAIT = 0.75;
const FADE = 0.95;

/** A running mean that starts at its first value. */
const ema = (old: number, now: number, weight: number): number => (old === 0 ? now : old + weight * (now - old));

export class Trade {
  s: BusinessState = newState();
  private readonly seed: number;
  private stream: Prng | null = null;
  /** What the arrivals read; made again at each step. */
  factors: market.Factors = market.NEUTRAL;
  /** The last step's view of the game, for the snapshot and the commands. Not saved. */
  shop: Shop | null = null;
  /** The energy meter at the last step, for what the power cost since. Not saved. */
  wattSeen: number | null = null;
  /** The laptop's numbers as the last snapshot sent them; null when they must be made again. */
  view: BusinessSnap | null = null;
  /** The last forecast and when it was made: it plays many futures, so it is made once a minute and after a command. Not saved. */
  sees: { tick: number; told: Forecaster } | null = null;

  /** The machines that worked in this tick, and all of them. Not saved. */
  private working = 0;
  private metered = 0;

  constructor(seed: number) {
    this.seed = seed;
  }

  /** The stream of the news, from the game's seed: made when it is first needed. */
  get rng(): Prng {
    this.stream ??= newBusinessRng(this.seed);
    return this.stream;
  }

  /** The arrivals' total against what they were without the market. */
  get demand(): number {
    return this.factors.demand;
  }

  weight(cls: string): number {
    return this.factors.weights[typeOfClass(cls)];
  }

  /** The classes that can arrive, each with its weight in the market. */
  weigh<C extends { id: string }>(mix: readonly [C, number][]): [C, number][] {
    return mix.map(([c, w]) => [c, w * this.weight(c.id)]);
  }

  /** The factor of the player's price on a job's pay. */
  pay(cls: string): number {
    return this.s.marketOpened === null ? 1 : PRICES[this.s.types[typeOfClass(cls)].price].pay;
  }

  /** What a shop of this size earns a minute when it serves everyone, right now; not much more than it earned, when its PC is too slow for that. */
  private live(shop: Shop): number {
    const { rep, jobPay, rows } = this.s;
    const all = shop.flow * rep * (jobPay > 0 ? jobPay : FIRST_PAY * shop.levelPay);
    const earned = rows.length < NORM.minutes ? all : meanIncome(rows) * NORM.over;
    return Math.max(1, Math.min(all, earned));
  }

  /** The same as campaigns are priced on: it moves in steps, so the prices on the screen hold still. */
  norm(shop: Shop): number {
    const { norm } = this.s;
    const live = this.live(shop);
    return norm === 0 || Math.abs(live / norm - 1) > 0.25 ? live : norm;
  }

  /** The player changed something: the laptop answers at once. */
  changed(): void {
    this.view = null;
    this.sees = null;
  }

  /** One step of the market and the accounts. Returns the dollars to take and what to tell the player. */
  step(shop: Shop): { take: number; notes: string[] } {
    this.shop = shop;
    this.view = null;
    if (shop.open < UNLOCK.accounts) {
      return { take: 0, notes: [] };
    }
    // The first step opens the books: it has no time behind it to charge for.
    const minutes = this.s.opened === null ? 0 : STEP_TICKS / MINUTE;
    this.s.opened ??= shop.tick;
    const notes = shop.open >= UNLOCK.marketing ? this.stepMarket(shop, minutes) : [];
    return { take: this.costs(shop, minutes, notes), notes };
  }

  private stepMarket(shop: Shop, minutes: number): string[] {
    const { s } = this;
    if (s.marketOpened === null) {
      s.marketOpened = shop.tick;
      s.rep = shop.reputation;
    }
    s.norm = this.norm(shop);
    planNews(s, this.rng, shop);
    landNews(s, shop.tick);
    // Clients of a kind that does not come yet know the shop by its name with the others.
    for (const t of TYPE_IDS.filter((x) => shop.mix[x] === 0)) {
      s.types[t].rep = market.meanRep(s.types, shop.mix);
    }
    const { cost, ended } = campaigns.runCampaigns(s, shop.tick, minutes);
    if (ended.length > 0) {
      this.changed();
    }
    s.owed.ads += cost;
    s.minute.ads += cost;
    market.moveMarket(s, shop, minutes);
    if (shop.open >= UNLOCK.rivals) {
      const pull = market.pulls(s, shop.mix);
      rivalsAnswer(s, { tick: shop.tick, pull, types: TYPE_IDS.filter((t) => shop.mix[t] > 0) });
    }
    this.factors = market.factorsOf(s, shop.mix);
    return ended.map((name) => `the campaign for ${name} is over`);
  }

  /** The running costs: whole dollars are taken as they add up; with no money left the campaigns stop and the rest is let go. */
  private costs(shop: Shop, minutes: number, notes: string[]): number {
    const { owed, minute } = this.s;
    minute.power += shop.power;
    minute.net += shop.net * minutes;
    owed.net += shop.net * minutes;
    const net = Math.floor(owed.net);
    const ads = Math.floor(owed.ads);
    owed.net -= net;
    owed.ads -= ads;
    if (net + ads > shop.money && campaigns.stopAll(this.s, shop.tick)) {
      this.changed();
      notes.push('no money left: the campaigns stop');
    }
    return Math.min(net + ads, shop.money);
  }

  /** Each machine says at each base tick whether it works. */
  meterBusy(busy: boolean): void {
    this.working += busy ? 1 : 0;
    this.metered++;
  }

  /** Every base tick, after the machines: the part of them that worked. The minute closes on the minute. */
  tick(now: { tick: number; levelPay: number }): void {
    const { s } = this;
    const { working } = this;
    const busy = working / Math.max(1, this.metered);
    this.working = 0;
    this.metered = 0;
    if (s.opened === null) {
      return;
    }
    s.minute.busy += busy / MINUTE;
    s.pace.worked += working;
    if ((now.tick - s.opened) % MINUTE === 0 && now.tick > s.opened) {
      closeMinute(s, now.levelPay);
      s.pace.worked *= FADE;
      s.pace.ran *= FADE;
    }
  }

  /** A request ended: the accounts, the reputation with its type and what a job of it takes. */
  jobEnded(job: JobEnd): void {
    const { s } = this;
    if (s.opened === null) {
      return;
    }
    const type = typeOfClass(job.cls);
    const at = TYPE_IDS.indexOf(type);
    if (job.end === 'done') {
      s.minute.done[at] = (s.minute.done[at] ?? 0) + 1;
      this.learn(type, job);
      this.earn(type, job.pay);
    } else {
      const { lost, failed } = s.minute;
      const list = job.end === 'failed' ? failed : lost;
      list[at] = (list[at] ?? 0) + 1;
    }
    if (s.marketOpened !== null) {
      const goal = job.end === 'done' ? market.deliveredGoal(job.used, job.late) : REP.goal[job.end];
      market.feedRep(s.types[type], job.end, goal);
    }
  }

  /** What a job of a type takes and pays: the mean of the first jobs, then the last ones count more. */
  private learn(type: ClientType, { base, waited, ran, usual }: JobEnd): void {
    const { s } = this;
    const t = s.types[type];
    t.jobs++;
    const weight = Math.max(LEARN, 1 / t.jobs);
    const mean = (old: number, now: number): number => old + (now - old) * weight;
    t.ran = mean(t.ran, Math.max(1, ran) / usual.ticks);
    t.paid = mean(t.paid, base / usual.pay);
    // (the reputation follows each wait, so one long wait counts for less than its ticks)
    t.wait = mean(t.wait ** WAIT, Math.max(1, waited) ** WAIT) ** (1 / WAIT);
    s.jobPay = ema(s.jobPay, base, 0.06);
    s.pace.ran += Math.max(1, ran);
  }

  /** Money from a type of client (a fee is negative). */
  earn(type: ClientType, dollars: number): void {
    const { s } = this;
    if (s.opened === null) {
      return;
    }
    const at = TYPE_IDS.indexOf(type);
    s.minute.income[at] = (s.minute.income[at] ?? 0) + dollars;
  }

  /** A part was bought (or sold: a negative price). */
  bought(part: { name: string; price: number }, now: { tick: number; levelPay: number }): void {
    if (this.s.opened === null || part.price === 0) {
      return;
    }
    if (part.price < 0) {
      this.s.minute.parts += part.price;
    } else {
      addPurchase(this.s, part, now);
    }
  }
}
