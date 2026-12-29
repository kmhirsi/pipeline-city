import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import type { MarketSnap, TypeSnap } from './snapTypes';
import * as kit from './testkit';
import type { ClientType } from './types';

/** A shop that has done jobs for a while. */
function shop(): Game {
  const g = kit.shop(6, { seed: 4 });
  kit.run(g, 12);
  return g;
}
const marketOf = (g: Game): MarketSnap => must(g.businessSnap()?.market, 'an open market');
const typeOf = (g: Game, id: ClientType): TypeSnap =>
  must(
    marketOf(g).types.find((t) => t.id === id),
    id,
  );

describe('the forecast of a shop', () => {
  it('a larger campaign brings more of its clients, takes more of the others, and costs more', () => {
    const g = shop();
    const { jobs, campaigns } = typeOf(g, 'web');
    const [small, medium, large] = campaigns.map((p) => p.jobs);
    expect(small).toBeGreaterThan(jobs);
    expect(medium).toBeGreaterThan(must(small, 'plan'));
    expect(large).toBeGreaterThan(must(medium, 'plan'));
    expect(campaigns.map((p) => p.cost)).toStrictEqual(marketOf(g).budgets);
    expect(must(campaigns[2], 'plan').others).toBeLessThan(must(campaigns[0], 'plan').others);
  });

  it('the price that is set changes nothing', () => {
    expect(typeOf(shop(), 'everyday').prices[1]).toMatchObject({ gain: 0, give: 0 });
  });

  it('a type that runs can only be changed or stopped, and its end brings the cost to nothing', () => {
    const g = shop();
    g.promote({ type: 'web', budget: 1 });
    expect(typeOf(g, 'web').stop?.cost).toBe(0);
    expect(typeOf(g, 'data').stop).toBeNull();
    expect(marketOf(g).now.cost).toBe(marketOf(g).budgets[1]);
  });

  it('a second campaign takes clients from the first', () => {
    const g = shop();
    g.promote({ type: 'web', budget: 1 });
    const alone = typeOf(g, 'web').jobs;
    g.promote({ type: 'data', budget: 1 });
    expect(typeOf(g, 'web').jobs).toBeLessThan(alone);
  });

  it('with both places taken there is a plan for each campaign that can make room', () => {
    const g = shop();
    g.promote({ type: 'web', budget: 1 });
    g.promote({ type: 'data', budget: 1 });
    const ids = marketOf(g).campaigns.map((c) => c.id);
    expect([...new Set(typeOf(g, 'everyday').campaigns.map((p) => p.replaces))]).toStrictEqual(ids);
    expect(typeOf(g, 'web').campaigns.every((p) => p.replaces === null)).toBe(true);
  });
});
