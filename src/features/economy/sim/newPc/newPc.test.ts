/* oxlint-disable import/max-dependencies -- the purchase from the message to the clients: the shop, the sheet's rules, the room and the save */
import { describe, expect, it } from 'vitest';
import { layoutOf } from '../../../board/sim/buildspecs';
import type * as builds from '../../../board/sim/buildspecs';
import { requireDefined } from '../../../board/sim/requireDefined';
import { Game } from '@/worker/game/game';
import { netRig } from '@/worker/game/testkit';
import { purchasesOf } from '@/worker/game/snapshotPlayer';
import { handleMessage, newHost } from '@/worker/host';
import { planOf } from '../copyMachine';
import { offerPrice, SELL_RATE } from '../economyCatalog';
import { unlockLevelOf } from '../levels';
import { DELIVERY, LOW_PC, specsOf } from '../machineOffers';
import { sellMachine } from '../whole';
import { newPc } from './newPc';
import type * as orders from './newPc';
import { fitPc, heatOf, troubleOf } from './pcFit';
import { PC_BUILDS, suggestedPc } from './pcRecipes';
import { settlePc } from './settlePc';

/** A player with one PC on the network and this much money. */
const player = (money = 1_000_000): Game => {
  const g = netRig('ssd1');
  g.money = money;
  g.inventory = [];
  return g;
};

const buy = (g: Game, order: orders.PcOrder): Game => {
  const r = newPc(g, order);
  return requireDefined(r.ok ? g.biz.machine(r.machine) : undefined, r.ok ? 'no PC' : r.reason);
};

const layoutNow = ({ board, os }: Game): builds.BuildLayout =>
  layoutOf({ caseTier: board.caseTier, boardTier: board.tier, devices: board.devices, os: os?.spec.tier ?? 0 });

const sorted = (l: builds.BuildLayout): builds.BuildLayout => ({
  ...l,
  parts: l.parts.toSorted((a, b) => a.slot.localeCompare(b.slot)),
});

const priceOf = (l: builds.BuildLayout): number => specsOf(l).reduce((sum, x) => sum + (offerPrice(x) ?? 0), DELIVERY);

/** What is wrong with a build, and the parts as they fit. */
function judged(l: builds.BuildLayout): { layout: builds.BuildLayout; wrong: unknown[] } {
  const r = fitPc(l);
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return { layout: sorted(r.layout), wrong: [...troubleOf(r.board, l.os), ...heatOf(r.board)] };
}

/** The build that the shop suggests to a player with this much money. */
const bestAt = (money: number): builds.BuildLayout =>
  suggestedPc({ purchases: purchasesOf(player(money)), parts: [], money });

const nameOf = (l: builds.BuildLayout): string => specsOf(l).join(' ');

describe('the builds that the shop suggests', () => {
  it.each(PC_BUILDS.map((l) => [nameOf(l), l] as const))('%s has no fault and stays cool', (_, layout) => {
    expect(judged(layout)).toStrictEqual({ layout: sorted(layout), wrong: [] });
  });

  it('are open at the levels that sell a new PC, the plainest one from the first', () => {
    expect(Math.max(...specsOf(LOW_PC).map((x) => unlockLevelOf(x)))).toBeLessThanOrEqual(10);
    const levels = PC_BUILDS.map((l) => Math.max(...specsOf(l).map((x) => unlockLevelOf(x))));
    expect(levels).toStrictEqual(levels.toSorted((a, b) => b - a));
  });

  it('is the best one for two thirds of the money, and the plainest one for a player who has too little', () => {
    const [best] = PC_BUILDS;
    expect(bestAt(1_000_000)).toStrictEqual(best);
    expect(bestAt(1500)).toStrictEqual(LOW_PC); // (the plain Rock tower build is $1,282)
    expect(bestAt(2000)).toStrictEqual(PC_BUILDS.at(-2));
    expect(bestAt(10)).toStrictEqual(LOW_PC);
  });
});

describe('a new PC with the parts of the player', () => {
  it('costs its parts and the delivery, waits in Parts, and leaves nothing to sell', () => {
    const g = player(),
      parts = [...g.inventory],
      layout = requireDefined(PC_BUILDS.at(-2), 'a build'),
      pc = buy(g, { layout });
    expect(1_000_000 - g.money).toBe(priceOf(layout));
    expect(sorted(layoutNow(pc))).toStrictEqual(sorted(layout));
    expect([pc.place, pc.powered, g.biz.focus]).toStrictEqual([null, false, 1]);
    expect(g.inventory).toStrictEqual(parts);
  });

  it('starts at its place with every cable in, and clients come to it at once', () => {
    const g = player(),
      pc = buy(g, { layout: LOW_PC });
    expect(settlePc(pc, 'bench')).toStrictEqual({ ok: true });
    expect([pc.powered, pc.missingCables(), pc.cables['lan']]).toStrictEqual([true, [], true]);
    for (let i = 0; i < 60; i++) {
      g.advanceBaseTick();
    }
    const { offline, clients } = pc.machineSummary();
    expect(offline).toBeNull();
    expect(clients.length).toBeGreaterThan(0);
    expect(g.undoDeal()).toStrictEqual({ ok: true });
    expect([g.biz.machines.length, g.money]).toStrictEqual([1, 1_000_000]);
  });

  it('takes the parts that lie in Parts, and Undo puts them back', () => {
    const g = player();
    g.inventory.push({ id: 'cpu', spec: 'cpu2' }, { id: 'board', spec: 'board1' });
    const parts = g.inventory.map((i) => i.id).toSorted();
    buy(g, { layout: LOW_PC });
    expect(1_000_000 - g.money).toBe(priceOf(LOW_PC) - 280 - 120);
    expect(g.inventory.map((i) => i.id)).not.toContain('board');
    expect(g.undoDeal().ok).toBe(true);
    expect(g.inventory.map((i) => i.id).toSorted()).toStrictEqual(parts);
  });

  it('brings only its case, its board and the fans of the case to a player who builds it, with the rest in Parts', () => {
    const g = player(),
      before = g.inventory.length,
      pc = buy(g, { layout: LOW_PC, hand: true });
    expect(layoutNow(pc)).toMatchObject({ parts: [{ slot: 'front0' }, { slot: 'front1' }], os: 0 });
    expect(
      g.inventory
        .slice(before)
        .map((i) => i.spec)
        .toSorted(),
    ).toStrictEqual(['cooler1', 'cpu2', 'fan120', 'os1', 'psu1', 'ram2', 'ssd1']);
    settlePc(pc, 'bench');
    expect(pc.powered).toBe(false);
  });

  it('can be like any PC, with its OS, its clocks and its name', () => {
    const g = player();
    g.name = 'Web box';
    const pc = buy(g, { like: 1 });
    expect(sorted(layoutNow(pc))).toStrictEqual(sorted(layoutNow(g)));
    expect([pc.name, pc.place]).toStrictEqual(['Web box 2', null]);
    settlePc(pc, 'bench');
    expect(pc.powered).toBe(true);
  });

  it('brings no money when it is sold at once', () => {
    const g = player(),
      pc = buy(g, { layout: LOW_PC });
    expect(sellMachine(pc, false).ok).toBe(true);
    expect(1_000_000 - g.money).toBeGreaterThanOrEqual(DELIVERY + (1 - SELL_RATE) * (1017 - DELIVERY));
  });

  it('is refused with the reason, and nothing is bought', () => {
    const g = player(500);
    expect(newPc(g, { layout: LOW_PC })).toMatchObject({ ok: false, reason: 'it costs $1,017, and you have $500' });
    expect(newPc(g, { layout: { ...LOW_PC, boardTier: 3 } })).toMatchObject({ ok: false });
    expect(newPc(g, { layout: { ...LOW_PC, parts: [{ spec: 'cpus1', slot: 'cpu0' }] } })).toMatchObject({ ok: false });
    expect(newPc(g, { like: 7 })).toStrictEqual({ ok: false, reason: 'there is no such PC' });
    g.money = 1e6;
    g.cfg.levelGating = true;
    expect(planOf(g, LOW_PC).why).toMatch(/from level 10$/u);
    expect([g.money, g.biz.machines.length]).toStrictEqual([1e6, 1]);
  });

  it('is there after a save while it waits, and starts at its place', () => {
    const g = player();
    buy(g, { layout: LOW_PC });
    const again = Game.fromSave(g.toSave(), g.cfg),
      pc = requireDefined(again.biz.machine(2), 'PC 2');
    settlePc(pc, 'bench');
    expect(pc.powered).toBe(true);
  });

  it('goes by the messages of the page', () => {
    const h = newHost();
    h.game = player();
    const post = (m: Parameters<typeof handleMessage>[1]): string[] => handleMessage(h, m).map((r) => r.type);
    expect(post({ type: 'newPc', order: { layout: LOW_PC } })).toStrictEqual(['snapshot']);
    expect(post({ type: 'placePc', machine: 2, place: 'bench' })).toStrictEqual(['snapshot']);
    expect(h.game?.biz.machine(2)?.powered).toBe(true);
  });
});
