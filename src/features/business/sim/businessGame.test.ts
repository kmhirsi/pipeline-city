import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { SECOND_PC } from '@/features/economy/sim/machineOffers';
import { Game } from '@/worker/game/game';
import { placePc } from '@/worker/game/site/placeGame';
import { BOUNDS, INTERNET_FEE, MINUTE, PRICES } from './config';
import { NEUTRAL } from './market';
import type { TypeSnap } from './snapTypes';
import { shop } from './testkit';
import type { ClientType } from './types';

const ticks = (g: Game, n: number): Game => {
  for (let i = 0; i < n; i++) {
    g.advanceBaseTick();
  }
  return g;
};
const at = (startLevel: number, startMoney = 5000, seed = 4): Game =>
  new Game({ seed, preassembled: true, startLevel, economy: { startMoney } });

/** Buys the second PC and builds it from its kit, a drive and an OS. */
function secondPc(g: Game): Game {
  g.purchase(SECOND_PC.id);
  const pc = must(g.biz.machine(2), 'PC 2');
  placePc(pc, 'bench');
  for (const id of ['ssd1', 'os1']) {
    pc.purchase(id);
  }
  for (const spec of [...SECOND_PC.kit, 'ssd1', 'os1']) {
    pc.install(
      must(
        pc.inventory.find((i) => i.spec === spec),
        spec,
      ).id,
    );
  }
  for (const cable of [...pc.missingCables(), 'lan']) {
    pc.connectCable(cable);
  }
  pc.powerButton();
  return pc;
}

const sum = (xs: number[]): number => xs.reduce((n, x) => n + x, 0);

/** What the clients paid for the jobs of one PC, by the job log. */
const paidBy = (g: Game, id: number): number =>
  sum(g.jobLog.filter((e) => (e.machine ?? 1) === id).map((e) => e.payout ?? 0));

/** A whole short game at level 6 with one campaign, as its save. */
function play(): string {
  const g = ticks(at(6), 300);
  g.promote({ type: 'everyday', budget: 2, length: 0 });
  return JSON.stringify(ticks(g, 900).toSave());
}

/** Where the arrivals' stream stands after some minutes, with or without a campaign. */
function draws(campaign: boolean): number {
  const g = new Game({ seed: 4, startLevel: 5, economy: { startMoney: 5000, baseDemandPerTick: 0 } });
  g.progress.poweredOn = true;
  ticks(g, 60);
  if (campaign) {
    g.promote({ type: 'web', budget: 3, length: 2 });
  }
  return ticks(g, 600).machine.prng.getState();
}

/** What the laptop shows of a type of client. */
const shown = (g: Game, id: ClientType): TypeSnap =>
  must(
    g.businessSnap()?.market?.types.find((t) => t.id === id),
    'type',
  );

/** What an internet plan costs a minute. */
const fee = (tier: number): number => must(INTERNET_FEE[tier], 'fee');

describe('the business in a game', () => {
  it('below level 4 it does nothing: no accounts, no draw, the arrivals as they were', () => {
    const g = at(3);
    const rng = g.trade.rng.getState();
    ticks(g, 4 * MINUTE);
    expect(g.level).toBeLessThan(4);
    expect(g.trade.s.opened).toBeNull();
    expect(g.snapshot().business).toBeNull();
    expect(g.trade.rng.getState()).toBe(rng);
    expect(g.trade.factors).toBe(NEUTRAL);
  });

  it('the accounts open at 4, the market at 5, the rivals at 6', () => {
    const [four, five, six] = [4, 5, 6].map((l) => ticks(at(l), 20).snapshot().business);
    expect(four?.accounts).toBeDefined();
    expect(four?.market).toBeNull();
    expect(five?.market?.rivals).toBe(false);
    expect(five?.market?.types[0]?.rivals).toStrictEqual([]);
    expect(six?.market?.rivals).toBe(true);
  });

  it('several machines share one market, and a type is judged by the machine its port leads to', () => {
    const g = shop(5, { seed: 1 });
    const second = Game.join(g.biz, { id: 2, kind: 'pc', name: 'PC 2' });
    ticks(g, 2 * MINUTE);
    expect(second.trade).toBe(g.trade);
    expect(must(g.trade.s.rows[0], 'row').busy).toBeLessThanOrEqual(0.5);
    expect(shown(g, 'data').can).toBe(1); // Data runs on the PC, and not in a bare case
    g.biz.room.ports = { data: second.id };
    g.trade.view = null;
    expect(shown(g, 'data').can).toBe(0);
  });

  it('the accounts count both PCs: the work, the power and the price of the second one', () => {
    const g = shop(5, { seed: 1, economy: { baseDemandPerTick: 0.06 } });
    ticks(g, 20);
    const second = secondPc(g);
    second.setPort('everyday');
    ticks(g, 2 * MINUTE);
    const { rows, minute, purchases } = g.trade.s;
    const booked = [...rows, minute];
    expect(paidBy(g, 1)).toBeGreaterThan(0);
    expect(paidBy(g, 2)).toBeGreaterThan(0);
    expect(sum(booked.flatMap((r) => r.income))).toBeCloseTo(paidBy(g, 1) + paidBy(g, 2));
    expect(second.wattTicks).toBeGreaterThan(0);
    const metered = (g.wattTicks + second.wattTicks) / 3600;
    expect(sum(booked.map((r) => r.power)) / (metered * g.cfg.powerRatePerWh)).toBeCloseTo(1, 1);
    expect(must(purchases[0], 'the purchase')).toMatchObject({
      names: expect.arrayContaining(['New PC']) as unknown,
    });
  });

  it('a job that crashes is lost: no income, less reputation in its type, and the accounts count it', () => {
    const g = ticks(at(5), MINUTE);
    const { rep, jobPay } = g.trade.s.types.data;
    g.tradeJob({ cls: 'db', arrival: 0, deadline: 100 }, { end: 'failed' });
    const { minute, types } = g.trade.s;
    expect(minute.failed[1]).toBe(1);
    expect([minute.lost[1], minute.income[1]]).toStrictEqual([0, 0]);
    expect(types.data.rep).toBeLessThan(rep);
    expect(types.data.jobPay).toBe(jobPay);
    ticks(g, MINUTE);
    expect(g.snapshot().business?.accounts.failed).toBeGreaterThan(0);
    expect(shown(g, 'data').failed).toBeGreaterThan(0);
  });

  it('the sandbox has every screen open from the start, and its money stands still', () => {
    const g = new Game({ seed: 1, sandbox: true, preassembled: true });
    expect(g.snapshot().business?.market?.rivals).toBe(true);
    const { money } = g;
    expect(g.promote({ type: 'web', budget: 1, length: 1 }).ok).toBe(true);
    ticks(g, 3 * MINUTE);
    expect(g.money).toBe(money);
    expect(g.trade.s.campaigns[0]?.spent).toBeGreaterThan(0);
  });

  it('the same game twice is the same, business and all', () => {
    expect(play()).toBe(play());
  });

  it('what the business does never moves the stream of the arrivals', () => {
    expect(draws(true)).toBe(draws(false));
  });

  it('a price changes what a job of that type pays, and only that type', () => {
    const g = ticks(at(5), 60);
    expect(g.setPrice('data', 'premium').ok).toBe(true);
    expect(g.trade.pay('db')).toBe(PRICES.premium.pay);
    expect(g.trade.pay('cli')).toBe(1);
    expect(g.setPrice('data', 'free').ok).toBe(false);
    expect(g.setPrice('nobody', 'cheap').ok).toBe(false);
  });

  it('a type or a screen that is not open yet is refused with its level', () => {
    expect(ticks(at(4), 20).setPrice('web', 'cheap')).toMatchObject({ reason: 'marketing opens at level 5' });
    expect(ticks(at(5), 20).promote({ type: 'secure', budget: 0, length: 0 })).toMatchObject({
      reason: 'these clients come from level 9',
    });
  });

  it('a campaign takes its budget from the money and brings more requests of its type', () => {
    const g = ticks(at(5), 60);
    const { money } = g;
    const before = g.trade.weight('cli');
    g.promote({ type: 'everyday', budget: 3, length: 1 });
    ticks(g, 10 * MINUTE);
    expect(g.snapshot().business?.market?.campaigns[0]?.spent).toBeGreaterThan(0);
    expect(g.trade.weight('cli')).toBeGreaterThan(before * 1.3);
    expect(g.trade.demand).toBeLessThanOrEqual(BOUNDS.demand[1]);
    expect(money).toBeGreaterThan(0);
  });

  it('with no money the campaigns stop and the money never goes under zero', () => {
    const g = new Game({
      seed: 4,
      preassembled: true,
      startLevel: 5,
      economy: { startMoney: 0.6, baseDemandPerTick: 0, startQueue: [] },
    });
    ticks(g, 60);
    expect(g.promote({ type: 'everyday', budget: 0, length: 2 }).ok).toBe(true);
    ticks(g, 60 * MINUTE);
    expect(g.money).toBeGreaterThanOrEqual(0);
    expect(g.trade.s.campaigns.every((c) => c.over)).toBe(true);
  });

  it('the internet plan costs its fee a minute from level 4', () => {
    const g = new Game({
      seed: 4,
      preassembled: true,
      startLevel: 4,
      economy: { startMoney: 500, baseDemandPerTick: 0, startQueue: [] },
    });
    g.ispTier = 2;
    ticks(g, 10 * MINUTE + 5);
    expect(500 - g.money).toBeGreaterThanOrEqual(fee(2) * 10 - 1);
    expect(500 - g.money).toBeLessThanOrEqual(fee(2) * 10 + 1);
    expect(g.snapshot().business?.accounts.costs.internet).toBeCloseTo(fee(2), 6);
  });

  it('the accounts count the energy that the bill counts, the air conditioner too', () => {
    const g = ticks(at(4), 60);
    g.shopNow();
    const wh = g.unbilledWh();
    g.biz.site.climate.wattTicks += 5 * 3600;
    expect(g.unbilledWh() - wh).toBeCloseTo(5, 6);
    expect(g.shopNow().power).toBeCloseTo(5 * g.cfg.powerRatePerWh, 6);
  });

  it('a job that expires costs reputation with its type of client', () => {
    const g = ticks(at(5), 60);
    const { rep } = g.trade.s.types.data;
    g.enqueue({ template: 'db.index', cls: 'db' });
    ticks(g, 12 * MINUTE);
    expect(g.trade.s.types.data.rep).toBeLessThan(rep);
  });
});
