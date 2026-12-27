import { describe, expect, it } from 'vitest';
import { eachType, TYPE_IDS } from './clientTypes';
import { BOUNDS, CAMPAIGN, PRICES, REP } from './config';
import { boostOf, deliveredGoal, factorsOf, feedRep, moveMarket, pulls, shareOf } from './market';
import { newState } from './state';
import type { BusinessState } from './types';

const MIX = { everyday: 65, data: 20, web: 15, secure: 0, compute: 0 };

/** The market after `minutes` in which nothing else happens, at a reputation of 1. */
function settle(s: BusinessState, minutes: number): BusinessState {
  for (let i = 0; i < minutes * 6; i++) {
    moveMarket(s, { tick: i * 10, reputation: 1 }, 1 / 6);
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

  it('each extra dollar of a campaign does less, and two campaigns share the audience', () => {
    const [a, b, c] = [boostOf(0.05, 1), boostOf(0.1, 1), boostOf(0.15, 1)] as const;
    expect(b - a).toBeGreaterThan(c - b);
    expect(boostOf(1, 1)).toBeLessThanOrEqual(CAMPAIGN.most);
    expect(boostOf(0.1, 2)).toBeCloseTo(boostOf(0.1, 1) * CAMPAIGN.shared, 9);
  });

  it('the effect of a campaign builds up and fades after its end', () => {
    const s = newState();
    const c = {
      id: 1,
      type: 'web' as const,
      budget: 5,
      power: 0.1,
      start: 0,
      end: 9e9,
      over: false,
      spent: 0,
      brought: 0,
    };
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
