// The market model: what share of each type of client comes to the player, and what that does to the arrivals. Pure functions over the
// business's state; the rules and the bounds are in ../BUSINESS.md "The market".

import { eachType, RIVAL_IDS, rivalPull, TYPE_IDS } from './clientTypes';
import { BOUNDS, CAMPAIGN, KNOWN, MARKET, PRICES, REP, RIVAL } from './config';
import type { BusinessState, ClientType, PerType, PriceLevel, RivalId, TypeState } from './types';

export const clamp = (x: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, x));

/** `now` moved towards `goal` over `minutes`, at a time constant of `tau` minutes. */
const glide = (now: number, goal: number, over: { minutes: number; tau: number }): number =>
  goal + (now - goal) * Math.exp(-over.minutes / over.tau);

const sumOf = (xs: PerType): number => TYPE_IDS.reduce((n, t) => n + xs[t], 0);

/** The mean reputation over the types, by how much each one sends (so that an even reputation, good or bad, changes nothing). */
export function meanRep(types: BusinessState['types'], mix: PerType): number {
  const total = sumOf(mix);
  return total > 0 ? TYPE_IDS.reduce((n, t) => n + types[t].rep * mix[t], 0) / total : REP.start;
}

/** The player's pull in each type: 1 at a normal price, with no campaign and an even reputation. A campaign costs pull in every other type: the town takes the shop for a specialist, the more so the more work of the type there is. */
export function pulls(s: BusinessState, mix: PerType): PerType {
  const mean = meanRep(s.types, mix);
  const total = Math.max(1e-6, sumOf(mix));
  const left = eachType((t) => 1 / (1 + (CAMPAIGN.besides * s.types[t].boost * mix[t]) / total));
  const all = TYPE_IDS.reduce((n, t) => n * left[t], 1);
  return eachType((t) => {
    const { rep, pricePull, boost } = s.types[t];
    return clamp(rep / mean, REP.apart) ** REP.power * pricePull * (1 + boost) * (all / left[t]);
  });
}

/** What one rival pulls in a type now. */
export const rivalNow = (s: BusinessState, type: ClientType, rival: RivalId): number =>
  rivalPull(rival, type) * s.rivals[type][rival].mul;

/** What all the rivals of a type pull now. */
export const rivalsNow = (s: BusinessState, type: ClientType): number =>
  RIVAL_IDS.reduce((n, r) => n + rivalNow(s, type, r), 0);

/** What makes clients of a type accept a premium price, each 0 to 1: the shop is known for this work, and does it well for its rivals. */
export interface Standing {
  known: number;
  good: number;
  /** The type's part in the shop's work, and the part at which they all know the shop for it. */
  part: number;
  partAll: number;
  /** The reputation with them at which they all accept: strong rivals raise it. */
  repAll: number;
}

const odds = (part: number): number => part / Math.max(1e-6, 1 - part);
const partOf = (o: number): number => o / (1 + o);
/** How far `x` is on the way from the first number to the second, 0 to 1. */
const along = (x: number, [from, to]: readonly [number, number]): number => clamp((x - from) / (to - from), [0, 1]);

/** `focus`: what the shop is known for (`TypeState`), now or as it would be with a price or a campaign that is only looked at. */
export function standingOf(s: BusinessState, mix: PerType, at: { type: ClientType; focus: number }): Standing {
  const { type, focus } = at;
  const usual = odds(mix[type] / Math.max(1e-6, sumOf(mix)));
  const ask = rivalsNow(s, type) / MARKET.rivals;
  return {
    known: along(focus, KNOWN.focus),
    good: along(s.types[type].rep / ask, KNOWN.rep),
    part: partOf(usual * focus),
    partAll: partOf(usual * KNOWN.focus[1]),
    repAll: Math.min(REP.max, KNOWN.rep[1] * ask),
  };
}

/** What a price pulls once the clients know it. Only a premium depends on who asks it. */
const pullOfPrice = (price: PriceLevel, who: Pick<Standing, 'known' | 'good'>): number =>
  price === 'premium'
    ? PRICES.premium.pull + (KNOWN.pull - PRICES.premium.pull) * who.known * who.good
    : PRICES[price].pull;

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

/** `demand`: how the town's demand for a type stands now. */
function weightsOf(s: BusinessState, mix: PerType, demand: (t: ClientType) => number): PerType {
  const pull = pulls(s, mix);
  return eachType((t) => weightOf({ rep: s.rep, pull: pull[t], rivals: rivalsNow(s, t), demand: demand(t) }));
}

export function factorsOf(s: BusinessState, mix: PerType): Factors {
  const weights = weightsOf(s, mix, (t) => s.types[t].demand);
  const total = sumOf(mix);
  const sum = sumOf(eachType((t) => mix[t] * weights[t]));
  return { weights, demand: total > 0 ? clamp(sum / total, BOUNDS.demand) : 1 };
}

/** What the town comes to know the shop for (`TypeState.focus`): its own doing, so the swings of demand do not count. */
export function focusGoals(s: BusinessState, mix: PerType): PerType {
  const weights = weightsOf(s, mix, () => 1);
  const all = sumOf(mix);
  const sent = sumOf(eachType((t) => mix[t] * weights[t]));
  return eachType((t) =>
    mix[t] > 0 && mix[t] < all ? (weights[t] * (all - mix[t])) / (sent - mix[t] * weights[t]) : 1,
  );
}

/** How far the screens look ahead, in steps of some minutes. */
const AHEAD = { steps: 20, minutes: 3 } as const;

/** The market as it will be once a type has had this price and this boost for an hour, with the rest as it is now. A premium's pull follows what the shop is known for, and that follows the requests the pull brings: so it is played in steps. */
export function lookAhead(
  s: BusinessState,
  mix: PerType,
  at: { type: ClientType; boost: number; price: PriceLevel },
): { weights: PerType; standing: Standing } {
  const { type, boost, price } = at;
  const { minutes } = AHEAD;
  const mine = { ...s.types[type] };
  const then = { ...s, types: { ...s.types, [type]: mine } };
  for (let i = 0; i < AHEAD.steps; i++) {
    const pull = pullOfPrice(price, standingOf(then, mix, { type, focus: mine.focus }));
    mine.boost = glide(mine.boost, boost, { minutes, tau: boost > mine.boost ? CAMPAIGN.build : CAMPAIGN.fade });
    mine.pricePull = glide(mine.pricePull, pull, { minutes, tau: MARKET.priceTau });
    mine.focus = glide(mine.focus, focusGoals(then, mix)[type], { minutes, tau: KNOWN.tau });
  }
  return { weights: factorsOf(then, mix).weights, standing: standingOf(then, mix, { type, focus: mine.focus }) };
}

/** The pull a campaign adds: less for each extra dollar, and less when it shares the audience with another one. */
export const boostOf = (power: number, atOnce: number): number =>
  CAMPAIGN.most * (1 - Math.exp(-power / CAMPAIGN.scale)) * (atOnce > 1 ? CAMPAIGN.shared : 1);

/** What the campaigns of a type aim for: the strongest running one, less when two share the audience. */
export function boostGoal(s: BusinessState, type: ClientType): number {
  const running = s.campaigns.filter((c) => !c.over);
  const mine = running.find((c) => c.type === type);
  return mine ? boostOf(mine.power, running.length) : 0;
}

function moveType(s: BusinessState, mix: PerType, at: { type: ClientType; minutes: number; focus: number }): void {
  const { type, minutes, focus } = at;
  const t: TypeState = s.types[type];
  const goal = boostGoal(s, type);
  const pull = pullOfPrice(t.price, standingOf(s, mix, { type, focus: t.focus }));
  t.boost = glide(t.boost, goal, { minutes, tau: goal > t.boost ? CAMPAIGN.build : CAMPAIGN.fade });
  t.pricePull = glide(t.pricePull, pull, { minutes, tau: MARKET.priceTau });
  t.focus = glide(t.focus, focus, { minutes, tau: KNOWN.tau });
  t.demand = glide(t.demand, t.goal, { minutes, tau: MARKET.demandTau });
  t.rep = glide(t.rep, REP.start, { minutes, tau: REP.forget });
}

/** Where a rival's pull goes: its price cuts, and its campaign while it runs. */
const rivalGoal = (r: { cuts: number; adUntil: number | null }): number =>
  Math.min(RIVAL.most, RIVAL.cut ** r.cuts * (r.adUntil === null ? 1 : RIVAL.ad));

/** Everything that glides, moved on by `minutes`. */
export function moveMarket(
  s: BusinessState,
  now: { tick: number; reputation: number; mix: PerType },
  minutes: number,
): void {
  s.rep = glide(s.rep, now.reputation, { minutes, tau: MARKET.repTau });
  const focus = focusGoals(s, now.mix);
  for (const type of TYPE_IDS) {
    moveType(s, now.mix, { type, minutes, focus: focus[type] });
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
