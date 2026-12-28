// Campaigns: what they cost against the size of the shop, start and stop, and the money they take and bring.

import { cents, usd } from '@/core/sim/usd';
import { CLIENT_TYPES } from './clientTypes';
import { CAMPAIGN, LEDGER, MINUTE } from './config';
import type { Answer, BusinessState, Campaign, ClientType } from './types';

/** The round amounts a budget can be, for each power of ten. */
const ROUND = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The smallest budget: ten cents a minute. */
const LEAST = 0.1;

/** The round amount nearest to `x` dollars, at least `LEAST`. */
export function roundDollars(x: number): number {
  if (x <= LEAST) {
    return LEAST;
  }
  const ten = 10 ** Math.floor(Math.log10(x));
  const [best = 1] = ROUND.toSorted((a, b) => Math.abs(a * ten - x) - Math.abs(b * ten - x));
  return Math.max(LEAST, cents(best * ten));
}

/** The budgets on offer now (dollars a minute), from what a normal shop of this size earns a minute. */
export const budgetsOf = (norm: number): number[] => CAMPAIGN.budgets.map((share) => roundDollars(share * norm));

export interface Order {
  type: ClientType;
  /** Which of the budgets and which of the lengths. */
  budget: number;
  length: number;
}

const isOrder = (o: Order): boolean =>
  CAMPAIGN.budgets[o.budget] !== undefined && CAMPAIGN.lengths[o.length] !== undefined;

/** Starts a campaign, or changes the one that runs for the same type (it goes on from now with the new budget and length). */
export function startCampaign(s: BusinessState, o: Order, now: { tick: number; norm: number; money: number }): Answer {
  if (!isOrder(o)) {
    return { ok: false, reason: 'no such budget or length' };
  }
  const budget = budgetsOf(now.norm)[o.budget] ?? 1;
  if (now.money < budget) {
    return { ok: false, reason: `needs ${usd(budget)} for the first minute, have ${usd(now.money)}` };
  }
  const running = s.campaigns.filter((c) => !c.over);
  const same = running.find((c) => c.type === o.type);
  const end = now.tick + (CAMPAIGN.lengths[o.length] ?? 0) * MINUTE;
  const power = budget / now.norm;
  if (same) {
    Object.assign(same, { budget, power, end });
    return { ok: true };
  }
  if (running.length >= CAMPAIGN.atOnce) {
    return { ok: false, reason: 'two campaigns run already: stop one first' };
  }
  s.campaigns.push({
    id: s.nextId++,
    type: o.type,
    budget,
    power,
    start: now.tick,
    end,
    over: false,
    spent: 0,
    brought: 0,
  });
  return { ok: true };
}

const finish = (c: Campaign, tick: number): void => {
  c.over = true;
  c.end = tick;
};

export function stopCampaign(s: BusinessState, id: number, tick: number): Answer {
  const c = s.campaigns.find((x) => x.id === id && !x.over);
  if (!c) {
    return { ok: false, reason: 'this campaign does not run' };
  }
  finish(c, tick);
  return { ok: true };
}

/** Whether an ended campaign still brings clients: it stays, so that its income can be told. */
const boosting = (s: BusinessState, c: Campaign): boolean =>
  s.types[c.type].boost > 0.01 && s.campaigns.findLast((x) => x.type === c.type) === c;

/** One step of the campaigns: they cost their budget and end on time. Returns what they cost; the ones that ended are told by name. */
export function runCampaigns(s: BusinessState, tick: number, minutes: number): { cost: number; ended: string[] } {
  let cost = 0;
  const ended: string[] = [];
  for (const c of s.campaigns.filter((x) => !x.over)) {
    c.spent += c.budget * minutes;
    cost += c.budget * minutes;
    if (tick >= c.end) {
      finish(c, tick);
      ended.push(CLIENT_TYPES[c.type].name);
    }
  }
  s.campaigns = s.campaigns.filter((c) => !c.over || tick < c.start + LEDGER.rows * MINUTE || boosting(s, c));
  return { cost, ended };
}

/** No money left: every campaign stops. */
export function stopAll(s: BusinessState, tick: number): boolean {
  const running = s.campaigns.filter((c) => !c.over);
  for (const c of running) {
    finish(c, tick);
  }
  return running.length > 0;
}

/** Income that a type's boost explains goes to its latest campaign (running, or fading). `part` is the part of its requests that the boost brought. */
export function creditCampaign(s: BusinessState, type: ClientType, amount: number): void {
  const c = s.campaigns.findLast((x) => x.type === type);
  if (c) {
    c.brought += amount;
  }
}
