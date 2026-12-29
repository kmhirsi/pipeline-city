import { describe, expect, it } from 'vitest';
import { eachType, RIVAL_IDS, TYPE_IDS } from './clientTypes';
import { lookAhead } from './ahead';
import { BOUNDS, CAMPAIGN, KNOWN, PRICES, REP } from './config';
import {
  boostOf,
  deliveredGoal,
  factorsOf,
  feedRep,
  focusGoals,
  moveMarket,
  pulls,
  shareOf,
  standingOf,
} from './market';
import { noMinutes } from './result';
import { newState } from './state';
import type { BusinessState, Campaign, ClientType } from './types';

const MIX = { everyday: 65, data: 20, web: 15, secure: 0, compute: 0, maths: 0 };

/** A campaign that does not end by itself. */
const campaign = (type: ClientType): Campaign => ({
  id: 1,
  type,
  budget: 5,
  power: 0.05,
  start: 0,
  end: null,
  over: false,
  spent: 0,
  before: null,
  since: noMinutes(1),
});

/** The market after `minutes` in which nothing else happens, at a reputation of 1. */
function settle(s: BusinessState, minutes: number): BusinessState {
  for (let i = 0; i < minutes * 6; i++) {
    moveMarket(s, { tick: i * 10, reputation: 1, mix: MIX }, 1 / 6);
  }
  return s;
}

describe('the market', () => {
  it('a neutral market changes nothing, whatever the reputation is, while it is even', () => {
    for (const rep of [REP.min, 30, 50, 100]) {
      const s = newState();
      for (const t of TYPE_IDS) {
        s.types[t].rep = rep;
      }
      const f = factorsOf(s, MIX);
      expect(f.demand).toBeCloseTo(1, 9);
      expect(Object.values(f.weights).every((w) => Math.abs(w - 1) < 1e-9)).toBe(true);
    }
  });

  it('a better reputation in one type brings more of it and less of the others', () => {
    const s = newState();
    s.types.data.rep = 90;
    const { weights } = factorsOf(s, MIX);
    expect(weights.data).toBeGreaterThan(1.05);
    expect(weights.everyday).toBeLessThan(1);
  });

  it('a type that the PC lets expire sends less, but its clients do not all turn to the other types', () => {
    const s = newState();
    s.types.data.rep = 15;
    const { weights } = factorsOf(s, MIX);
    expect(weights.data).toBeLessThan(0.85);
    expect(weights.everyday).toBeGreaterThan(1);
    expect(weights.everyday).toBeLessThan(1.15);
  });

  it('a price goes to the clients slowly: cheap brings more of them, premium fewer', () => {
    const s = newState();
    s.types.web.price = 'cheap';
    s.types.data.price = 'premium';
    settle(s, 1);
    expect(s.types.web.pricePull).toBeLessThan(1.1);
    settle(s, 60);
    expect(s.types.web.pricePull).toBeCloseTo(PRICES.cheap.pull, 2);
    const { weights } = factorsOf(s, MIX);
    expect(weights.web).toBeGreaterThan(1.1);
    expect(weights.data).toBeLessThan(0.85);
  });

  it('a premium holds with the clients who know the shop for this work, and not when all prices are premium', () => {
    const known = newState();
    known.types.web.price = 'premium';
    known.types.web.rep = 90;
    known.campaigns.push(campaign('web'));
    const all = newState();
    for (const t of TYPE_IDS) {
      all.types[t].price = 'premium';
    }
    // The start has both unknown; the reputation is kept from drifting back to the middle.
    for (let i = 0; i < 30; i++) {
      settle(known, 4);
      known.types.web.rep = 90;
      settle(all, 4);
    }
    expect(known.types.web.pricePull).toBeGreaterThan(0.85);
    expect(all.types.web.pricePull).toBeLessThan(0.3);
    expect(all.types.everyday.pricePull).toBeLessThan(0.3);
  });

  it('clients know a shop by its part of the work, and judge it by its reputation against the rivals', () => {
    const s = newState();
    const at = { type: 'web' as const, focus: KNOWN.focus[1] };
    expect(standingOf(s, MIX, { ...at, focus: 1 }).known).toBe(0);
    const before = standingOf(s, MIX, at);
    expect(before.known).toBe(1);
    expect(before.good).toBeCloseTo(0.5, 9);
    expect(before.partAll).toBeCloseTo(before.part, 9);
    for (const r of RIVAL_IDS) {
      s.rivals.web[r].mul = 1.2;
    }
    const after = standingOf(s, MIX, at);
    expect(after.good).toBeLessThan(before.good);
    expect(after.repAll).toBeGreaterThan(before.repAll);
  });

  it('swings of demand do not change what a shop is known for', () => {
    const s = newState();
    s.types.data.demand = 1.6;
    expect(focusGoals(s, MIX).data).toBeCloseTo(1, 9);
    s.types.data.boost = 2;
    expect(focusGoals(s, MIX).data).toBeGreaterThan(1.5);
  });

  it('a campaign takes pull from the other types', () => {
    const s = newState();
    s.types.data.boost = 2;
    const pull = pulls(s, MIX);
    expect(pull.data).toBeCloseTo(3, 9);
    expect(pull.web).toBeLessThan(0.8);
  });

  it('the look ahead tells what the market comes to', () => {
    const s = newState();
    const ahead = lookAhead(
      s,
      { mix: MIX, tick: 0, open: 5 },
      { campaigns: [campaign('web')], price: { type: 'web', level: 'premium' } },
    );
    s.types.web.price = 'premium';
    s.campaigns.push(campaign('web'));
    settle(s, 60);
    const then = factorsOf(s, MIX).weights;
    expect(Math.abs(ahead.weights.web / then.web - 1)).toBeLessThan(0.1);
    expect(Math.abs(ahead.weights.everyday / then.everyday - 1)).toBeLessThan(0.05);
  });

  it('each extra dollar of a campaign does less, and two campaigns share the audience', () => {
    const [a, b, c] = [boostOf(0.05, 1), boostOf(0.1, 1), boostOf(0.15, 1)] as const;
    expect(b - a).toBeGreaterThan(c - b);
    expect(boostOf(1, 1)).toBeLessThanOrEqual(CAMPAIGN.most);
    expect(boostOf(0.1, 2)).toBeCloseTo(boostOf(0.1, 1) * CAMPAIGN.shared, 9);
  });

  it('the effect of a campaign builds up and fades after its end', () => {
    const s = newState();
    const c = campaign('web');
    s.campaigns.push(c);
    settle(s, 1);
    const early = s.types.web.boost;
    settle(s, 30);
    const full = s.types.web.boost;
    c.over = true;
    settle(s, 5);
    expect(early).toBeLessThan(full / 2);
    expect(s.types.web.boost).toBeGreaterThan(full * 0.3);
    settle(s, 60);
    expect(s.types.web.boost).toBeLessThan(0.01);
  });

  it('the factors stay inside their bounds at the extremes', () => {
    for (const [rep, boost, demand] of [
      [REP.max, CAMPAIGN.most, 1.6],
      [REP.min, 0, 0.6],
    ] as const) {
      const s = newState();
      for (const t of TYPE_IDS) {
        Object.assign(s.types[t], { rep, boost, demand, pricePull: PRICES.cheap.pull });
      }
      const f = factorsOf(
        s,
        eachType(() => 1),
      );
      expect(f.demand).toBeGreaterThanOrEqual(BOUNDS.demand[0]);
      expect(f.demand).toBeLessThanOrEqual(BOUNDS.demand[1]);
      for (const w of Object.values(f.weights)) {
        expect(w).toBeGreaterThanOrEqual(BOUNDS.weight[0]);
        expect(w).toBeLessThanOrEqual(BOUNDS.weight[1]);
      }
    }
  });

  it('the share is the pull against the rivals', () => {
    expect(shareOf(1, 1, 3)).toBeCloseTo(0.25, 9);
    expect(pulls(newState(), MIX).web).toBe(1);
  });

  it('fast work builds the reputation, late and expired work costs it, inside 5 to 100', () => {
    expect(deliveredGoal(0, false)).toBeGreaterThan(deliveredGoal(0.9, false));
    expect(deliveredGoal(0.9, false)).toBeGreaterThan(deliveredGoal(2, true));
    const t = newState().types.web;
    for (let i = 0; i < 200; i++) {
      feedRep(t, 'expired', REP.goal.expired);
    }
    expect(t.rep).toBe(REP.min);
  });
});
