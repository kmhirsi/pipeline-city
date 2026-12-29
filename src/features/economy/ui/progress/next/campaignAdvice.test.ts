import { describe, expect, it } from 'vitest';
import type { MarketSnap } from '@/features/business/sim/snapTypes';
import { campaign, market, plan, type } from '@/features/business/ui/testkit';
import { Game } from '@/worker/game/game';
import type { Snapshot } from '@/worker/protocol';
import { badCampaign, moreClients } from './campaignAdvice';

/** A quiet shop that has done a job, with this market. */
function shop(m: MarketSnap, money = 1000): { s: Snapshot; machines: [] } {
  const s = new Game({ seed: 1, preassembled: true, startLevel: 5 }).snapshot();
  const accounts = { ...s.business?.accounts, busy: 0.8 };
  const jobLog = [{}];
  const business = { accounts, market: m };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the rules read these fields alone
  return { s: { ...s, money, tray: [], jobLog, business } as unknown as Snapshot, machines: [] };
}
const ask = (m: MarketSnap, money?: number): Parameters<typeof moreClients>[0] => ({
  ...shop(m, money),
  view: 1,
  alerts: [],
});

describe('the advice on campaigns', () => {
  const pays = market([type({ campaigns: [plan({ gain: 20 })] })]);

  it('names a campaign that likely pays, and opens the laptop on it', () => {
    expect(moreClients(ask(pays))).toMatchObject([
      {
        head: 'A Data campaign likely pays',
        fix: { act: { go: { to: 'marketing', client: 'data', budget: 1 } } },
      },
    ]);
  });

  it('says nothing for one that can lose, without the money, or while one runs', () => {
    const unsure = market([type({ campaigns: [plan({ gain: 3 })] })]);
    const runs = { ...pays, campaigns: [campaign()] };
    expect([ask(unsure), ask(pays, 50), ask(runs)].flatMap((a) => moreClients(a))).toStrictEqual([]);
  });

  it('stops one that likely loses, once it has had its time', () => {
    const types = [type({ stop: plan({ gain: 20 }) })];
    const old = market(types, [campaign({ id: 3 })]);
    const early = market(types, [campaign({ startedAgo: 5 })]);
    expect(badCampaign(ask(old))[0]?.fix?.act).toStrictEqual({ send: [{ type: 'stopPromotion', id: 3 }] });
    expect(badCampaign(ask(early))).toStrictEqual([]);
  });
});
