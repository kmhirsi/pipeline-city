import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { budgetsOf, roundDollars, runCampaigns, startCampaign, stopAll, stopCampaign } from './campaigns';
import { newState } from './state';

const NOW = { tick: 600, norm: 6, money: 300, pay: 1 };
const order = (type: 'web' | 'data' | 'everyday', budget = 1) => ({ type, budget });

describe('campaigns', () => {
  it('budgets are round amounts that grow with the shop', () => {
    expect(roundDollars(0.02)).toBe(0.1);
    expect(roundDollars(0.52)).toBe(0.5);
    expect(roundDollars(47)).toBe(50);
    expect(roundDollars(1234)).toBe(1000);
    const small = budgetsOf(6);
    const large = budgetsOf(60);
    expect(small).toStrictEqual([...new Set(small)].toSorted((a, b) => a - b));
    expect(large[0]).toBeGreaterThan(must(small[0], 'budget'));
  });

  it('two run at once at most, and the same type is changed instead of doubled', () => {
    const s = newState();
    expect(startCampaign(s, order('web'), NOW).ok).toBe(true);
    expect(startCampaign(s, order('data'), NOW).ok).toBe(true);
    expect(startCampaign(s, order('everyday'), NOW)).toMatchObject({ ok: false });
    expect(startCampaign(s, order('web', 2), { ...NOW, tick: 900 }).ok).toBe(true);
    expect(s.campaigns).toHaveLength(2);
    expect(s.campaigns[0]?.budget).toBe(budgetsOf(NOW.norm)[2]);
  });

  it('an unknown budget or no money is refused', () => {
    const s = newState();
    expect(startCampaign(s, order('web', 9), NOW).ok).toBe(false);
    expect(startCampaign(s, order('web'), { ...NOW, money: 0 }).ok).toBe(false);
    expect(s.campaigns).toHaveLength(0);
  });

  it('at the limit a new one can take the place of one that runs', () => {
    const s = newState();
    startCampaign(s, order('web'), NOW);
    startCampaign(s, order('data'), NOW);
    const { id } = must(s.campaigns[0], 'campaign');
    expect(startCampaign(s, { ...order('everyday'), replaces: id }, NOW).ok).toBe(true);
    expect(s.campaigns.map((c) => [c.type, c.over])).toStrictEqual([
      ['web', true],
      ['data', false],
      ['everyday', false],
    ]);
  });

  it('a campaign costs its budget a minute and runs until it is stopped', () => {
    const s = newState();
    startCampaign(s, order('web'), NOW);
    const { budget } = must(s.campaigns[0], 'campaign');
    expect(runCampaigns(s, 610, 0.5).cost).toBeCloseTo(budget / 2, 9);
    expect(runCampaigns(s, 9e6, 1)).toStrictEqual({ cost: budget, ended: [] });
  });

  it('a campaign of an old save that has an end ends on time', () => {
    const s = newState();
    startCampaign(s, order('web'), NOW);
    must(s.campaigns[0], 'campaign').end = 900;
    expect(runCampaigns(s, 890, 0.5).ended).toStrictEqual([]);
    expect(runCampaigns(s, 900, 0.5).ended).toStrictEqual(['Web']);
    expect(runCampaigns(s, 910, 1).cost).toBe(0);
  });

  it('a stop ends one, and only once; no money ends them all', () => {
    const s = newState();
    startCampaign(s, order('web'), NOW);
    startCampaign(s, order('data'), NOW);
    const { id } = must(s.campaigns[0], 'campaign');
    expect(stopCampaign(s, id, 700).ok).toBe(true);
    expect(stopCampaign(s, id, 700).ok).toBe(false);
    expect(stopAll(s, 700)).toBe(true);
    expect(stopAll(s, 700)).toBe(false);
  });
});
