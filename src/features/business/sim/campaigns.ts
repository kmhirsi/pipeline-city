// Campaigns: what they cost against the size of the shop, start and stop, and the money they take and bring.

import { cents, usd } from '@/core/sim/usd';
import { CLIENT_TYPES } from './clientTypes';
import { CAMPAIGN, LEDGER, MINUTE } from './config';
import { minutesBefore, noMinutes } from './result';
import type { Answer, BusinessState, Campaign, Order } from './types';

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

const finish = (c: Campaign, tick: number): void => {
  c.over = true;
  c.end = tick;
};

/** Starts a campaign that runs until it is stopped, or changes the budget of the one that runs for the same type. */
export function startCampaign(
  s: BusinessState,
  o: Order,
  now: { tick: number; norm: number; money: number; pay: number },
): Answer {
  const budget = CAMPAIGN.budgets[o.budget] === undefined ? undefined : budgetsOf(now.norm)[o.budget];
  if (budget === undefined) {
    return { ok: false, reason: 'no such budget' };
  }
  if (now.money < budget) {
    return { ok: false, reason: `needs ${usd(budget)} for the first minute, have ${usd(now.money)}` };
  }
  const running = s.campaigns.filter((c) => !c.over);
  const same = running.find((c) => c.type === o.type);
  const power = budget / now.norm;
  if (same) {
    Object.assign(same, { budget, power, end: null });
    return { ok: true };
  }
  const out = running.find((c) => c.id === o.replaces);
  if (running.length - (out ? 1 : 0) >= CAMPAIGN.atOnce) {
    return { ok: false, reason: 'two campaigns run already: stop one first' };
  }
  if (out) {
    finish(out, now.tick);
  }
  s.campaigns.push({
    id: s.nextId++,
    type: o.type,
    budget,
    power,
    start: now.tick,
    end: null,
    over: false,
    spent: 0,
    before: minutesBefore(s.rows, o.type, now.pay),
    since: noMinutes(now.pay),
  });
  return { ok: true };
}

export function stopCampaign(s: BusinessState, id: number, tick: number): Answer {
  const c = s.campaigns.find((x) => x.id === id && !x.over);
  if (!c) {
    return { ok: false, reason: 'this campaign does not run' };
  }
  finish(c, tick);
  return { ok: true };
}

/** One step of the campaigns: they cost their budget, and one from an old save ends on its time. Returns what they cost; the ones that ended are told by name. */
export function runCampaigns(s: BusinessState, tick: number, minutes: number): { cost: number; ended: string[] } {
  let cost = 0;
  const ended: string[] = [];
  for (const c of s.campaigns.filter((x) => !x.over)) {
    c.spent += c.budget * minutes;
    cost += c.budget * minutes;
    if (c.end !== null && tick >= c.end) {
      finish(c, tick);
      ended.push(CLIENT_TYPES[c.type].name);
    }
  }
  s.campaigns = s.campaigns.filter((c) => !c.over || tick < (c.end ?? 0) + LEDGER.rows * MINUTE);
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
