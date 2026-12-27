// The market model: what share of each type of client comes to the player, and what that does to the arrivals. Pure functions over the
// business's state; the rules and the bounds are in ../BUSINESS.md "The market".

import { eachType, RIVAL_IDS, rivalPull, TYPE_IDS } from './clientTypes';
import { BOUNDS, CAMPAIGN, MARKET, PRICES, REP, RIVAL } from './config';
import type { BusinessState, ClientType, PerType, RivalId, TypeState } from './types';

export const clamp = (x: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, x));

/** `now` moved towards `goal` over `minutes`, at a time constant of `tau` minutes. */
const glide = (now: number, goal: number, over: { minutes: number; tau: number }): number =>
  goal + (now - goal) * Math.exp(-over.minutes / over.tau);

/** The mean reputation over the types, by how much each one sends (so that an even reputation, good or bad, changes nothing). */
export function meanRep(types: BusinessState['types'], mix: PerType): number {
  const total = TYPE_IDS.reduce((n, t) => n + mix[t], 0);
  return total > 0 ? TYPE_IDS.reduce((n, t) => n + types[t].rep * mix[t], 0) / total : REP.start;
}

/** The player's pull in each type: 1 at a normal price, with no campaign and an even reputation. */
export function pulls(s: BusinessState, mix: PerType): PerType {
  const mean = meanRep(s.types, mix);
  return eachType((t) => {
    const { rep, pricePull, boost } = s.types[t];
    return clamp(rep / mean, REP.apart) ** REP.power * pricePull * (1 + boost);
  });
}

/** What one rival pulls in a type now. */
export const rivalNow = (s: BusinessState, type: ClientType, rival: RivalId): number =>
  rivalPull(rival, type) * s.rivals[type][rival].mul;

/** What all the rivals of a type pull now. */
export const rivalsNow = (s: BusinessState, type: ClientType): number =>
  RIVAL_IDS.reduce((n, r) => n + rivalNow(s, type, r), 0);

/** The player's part of a type's clients: their pull times the shop's reputation, against the rivals. */
export const shareOf = (rep: number, pull: number, rivals: number): number => (rep * pull) / (rep * pull + rivals);

/** How many times more (or fewer) requests a type sends than it would in a neutral market, within the bounds. */
export const weightOf = (at: { rep: number; pull: number; rivals: number; demand: number }): number =>
  clamp((at.demand * shareOf(at.rep, at.pull, at.rivals)) / shareOf(at.rep, 1, MARKET.rivals), BOUNDS.weight);

/** The part of the rivals' clients in a type that the player has taken since the start. */
export function lossOf(s: BusinessState, type: ClientType, pull: number): number {
  const kept = 1 - shareOf(s.rep, pull, rivalsNow(s, type));
  return 1 - kept / (1 - shareOf(s.rep, 1, MARKET.rivals));
}

/** The hook's numbers: the weight of each type in the arrivals, and the factor on their total. */
export interface Factors {
  weights: PerType;
  demand: number;
}

export const NEUTRAL: Factors = { weights: eachType(() => 1), demand: 1 };

export function factorsOf(s: BusinessState, mix: PerType): Factors {
  const pull = pulls(s, mix);
  const weights = eachType((t) =>
    weightOf({ rep: s.rep, pull: pull[t], rivals: rivalsNow(s, t), demand: s.types[t].demand }),
  );
  const total = TYPE_IDS.reduce((n, t) => n + mix[t], 0);
  const sum = TYPE_IDS.reduce((n, t) => n + mix[t] * weights[t], 0);
  return { weights, demand: total > 0 ? clamp(sum / total, BOUNDS.demand) : 1 };
}

/** The pull a campaign adds: less for each extra dollar, and less when it shares the audience with another one. */
export const boostOf = (power: number, atOnce: number): number =>
  CAMPAIGN.most * (1 - Math.exp(-power / CAMPAIGN.scale)) * (atOnce > 1 ? CAMPAIGN.shared : 1);

/** What the campaigns of a type aim for: the strongest running one, less when two share the audience. */
function boostGoal(s: BusinessState, type: ClientType): number {
  const running = s.campaigns.filter((c) => !c.over);
  const mine = running.find((c) => c.type === type);
  return mine ? boostOf(mine.power, running.length) : 0;
}

function moveType(s: BusinessState, type: ClientType, minutes: number): void {
  const t: TypeState = s.types[type];
  const goal = boostGoal(s, type);
  t.boost = glide(t.boost, goal, { minutes, tau: goal > t.boost ? CAMPAIGN.build : CAMPAIGN.fade });
  t.pricePull = glide(t.pricePull, PRICES[t.price].pull, { minutes, tau: MARKET.priceTau });
  t.demand = glide(t.demand, t.goal, { minutes, tau: MARKET.demandTau });
  t.rep = glide(t.rep, REP.start, { minutes, tau: REP.forget });
}

/** Where a rival's pull goes: its price cuts, and its campaign while it runs. */
const rivalGoal = (r: { cuts: number; adUntil: number | null }): number =>
  Math.min(RIVAL.most, RIVAL.cut ** r.cuts * (r.adUntil === null ? 1 : RIVAL.ad));

/** Everything that glides, moved on by `minutes`. */
export function moveMarket(s: BusinessState, now: { tick: number; reputation: number }, minutes: number): void {
  s.rep = glide(s.rep, now.reputation, { minutes, tau: MARKET.repTau });
  for (const type of TYPE_IDS) {
    moveType(s, type, minutes);
    for (const id of RIVAL_IDS) {
      const r = s.rivals[type][id];
      if (r.adUntil !== null && now.tick >= r.adUntil) {
        r.adUntil = null;
      }
      r.mul = glide(r.mul, rivalGoal(r), { minutes, tau: MARKET.priceTau });
    }
  }
}

/** How a job that ended moves the reputation with its type of client. */
export function feedRep(t: TypeState, end: keyof typeof REP.step, goal: number): void {
  t.rep = clamp(t.rep + REP.step[end] * (goal - t.rep), [REP.min, REP.max]);
}

/** What a delivered job is worth to the reputation: fast work the most, late work little. `used` is the part of its time limit that it took. */
export function deliveredGoal(used: number, late: boolean): number {
  return late ? REP.goal.late : REP.goal.fast + (REP.goal.justInTime - REP.goal.fast) * clamp(used, [0, 1]);
}
