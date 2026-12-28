/* oxlint-disable import/max-dependencies -- the room joins the game, its accounts and each part of the site */
// The room and its machines together: what a trip does, where the cords go, the air, the bill (SITE.md).

import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { fitServer } from '@/worker/game/server.testkit';
import { rig } from '@/worker/game/testkit';
import type { Row } from '../../business/sim/types';
import { ECONOMY } from '../../economy/sim/economy';
import { GOAL_PART } from './full';
import { fedSlots } from './machines';
import { setAirCon, setBreaker, setFeed } from './siteCommands';
import { roomSnap } from './siteSnap';
import { tickSite } from './siteTick';
import { siteWarnings } from './siteWarnings';

type Business = Game['biz'];

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

/** One processor, one supply. */
const SMALL = ['cpus1', 'heats1', 'psus1', 'ram3', 'ram3', 'ssd1', 'os3', ...Array.from({ length: 5 }, () => 'fan80s')];

/** The full rack, with the server in it. */
function atWall({ site }: Business): void {
  site.racks.place('half');
  site.racks.place('full');
  expect(site.racks.add({ kind: 'server', machine: 2 }, { rack: 'full' }).ok).toBe(true);
}

/** A PC at the desk and a server, both on. The server stands at the back wall when the wall circuit is there. */
function pair(wall = false): { biz: Business; pc: Game; server: Game } {
  const pc = rig('ssd1');
  const { biz } = pc;
  const router = pc.purchase('router2');
  pc.install(router.ok ? router.invId : '');
  const server = Game.join(biz, { id: 2, kind: 'server', name: 'Server 1', chassis: 4 });
  fitServer(server, SMALL);
  if (wall) {
    biz.site.power.wallCircuit = true;
    atWall(biz);
  }
  expect(pc.powerButton().ok).toBe(true);
  return { biz, pc, server };
}

/** So many ticks of the room, with the machines at these watts. */
function run(biz: Business, watts: number[], ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    for (const [i, g] of biz.machines.entries()) {
      g.wallW = g.powered ? (watts[i] ?? 0) : 0;
    }
    tickSite(biz);
  }
}

const powered = (biz: Business): boolean[] => biz.machines.map((g) => g.powered);

const notes = (biz: Business): string[] => biz.log.map((e) => e.text);

describe('a circuit that carries too much', () => {
  it('warns first, then lets go: every machine on it is off at once, and the room is quiet', () => {
    const { biz, pc } = pair();
    run(biz, [1300, 1300], 150);
    expect(powered(biz)).toStrictEqual([true, true]);
    expect(siteWarnings(pc)).toMatchObject([{ kind: 'circuit' }]);
    run(biz, [1300, 1300], 400);
    expect(powered(biz)).toStrictEqual([false, false]);
    expect(notes(biz).filter((n) => /wire|tripped/u.test(n))).toHaveLength(2);
    expect(biz.site.power.breakers.room.closed).toBe(false);
  });

  it('holds two strong PCs for ever', () => {
    const { biz, pc } = pair();
    run(biz, [600, 600], 5000);
    expect(powered(biz)).toStrictEqual([true, true]);
    expect(siteWarnings(pc)).toStrictEqual([]);
    expect(biz.site.climate.airC).toBe(25);
  });

  it('holds again once it is cool: the server starts by itself, the PC waits for the player', () => {
    const { biz, pc } = pair();
    run(biz, [1300, 1300], 600);
    biz.site.power.breakers.room.heat = 1;
    expect(setBreaker(biz, 'room', true)).toMatchObject({ ok: false });
    expect(JSON.stringify(pc.powerButton())).toContain('the breaker of the room circuit is off');
    run(biz, [], 200);
    expect(setBreaker(biz, 'room', true)).toStrictEqual({ ok: true });
    expect(powered(biz)).toStrictEqual([false, true]);
    expect(pc.powerButton().ok).toBe(true);
    run(biz, [1300, 1300], 600);
    expect(powered(biz)).toStrictEqual([false, false]);
  });

  it('leaves a server off when the player pressed its button while it had no power', () => {
    const { biz, server } = pair();
    setBreaker(biz, 'room', false);
    expect(powered(biz)).toStrictEqual([false, false]);
    server.powerButton();
    setBreaker(biz, 'room', true);
    expect(powered(biz)).toStrictEqual([false, false]);
  });
});

describe('the wall circuit', () => {
  it('has an outlet at the back wall alone: a machine at the desk stays on the room circuit', () => {
    const { biz } = pair(true);
    run(biz, [400, 300], 1);
    const now = roomSnap(biz).power.circuits;
    expect(now[0]?.loads.find((l) => l.machine === 1)).toMatchObject({ watts: 400, outlets: ['room'] });
    expect(now[1]?.loads).toMatchObject([{ machine: 2, watts: 300, outlets: ['room', 'rack'] }]);
    expect(setFeed(biz, { machine: 1, supply: 0, outlet: 'rack' })).toMatchObject({
      ok: false,
      reason: 'the wall circuit has no outlet at the desk',
    });
  });

  it('is not there before it is bought', () => {
    const { biz } = pair();
    atWall(biz);
    expect(setBreaker(biz, 'rack', false)).toMatchObject({ ok: false });
    expect(setFeed(biz, { machine: 2, supply: 0, outlet: 'rack' })).toMatchObject({ ok: false });
    expect(roomSnap(biz).power.circuits.map((c) => c.owned)).toStrictEqual([true, false]);
  });

  it('keeps its machine alive when the room circuit lets go, and takes it down with itself', () => {
    const { biz, server } = pair(true);
    expect([...fedSlots(server)]).toHaveLength(1);
    setBreaker(biz, 'room', false);
    expect(powered(biz)).toStrictEqual([false, true]);
    setBreaker(biz, 'rack', false);
    expect(powered(biz)).toStrictEqual([false, false]);
    expect([...fedSlots(server)]).toStrictEqual([]);
  });

  it('does not let go of the only cord of a machine that runs', () => {
    const { biz, server } = pair(true);
    expect(setFeed(biz, { machine: 2, supply: 0, outlet: 'room' })).toMatchObject({ ok: false });
    server.powerButton();
    expect(setFeed(biz, { machine: 2, supply: 0, outlet: 'room' })).toStrictEqual({ ok: true });
    server.powerButton();
    run(biz, [400, 300], 1);
    expect(roomSnap(biz).power.circuits[1]?.loads).toStrictEqual([]);
  });
});

describe('the air conditioner', () => {
  it('takes its power from a circuit, holds what the player sets, and is on the bill', () => {
    const { biz, pc } = pair(true);
    biz.money = 1_000_000;
    expect(pc.purchase('aircon1').ok).toBe(true);
    expect(biz.site.climate.airCon?.circuit).toBe('rack');
    const wh = pc.unbilledWh();
    expect(setAirCon(biz, { targetC: 20 })).toStrictEqual({ ok: true });
    run(biz, [900, 800], 6000);
    expect(biz.site.climate.airC).toBeCloseTo(20, 0);
    expect(roomSnap(biz).power.circuits[1]?.loads.find((l) => l.kind === 'air')?.watts).toBeGreaterThan(400);
    expect(pc.unbilledWh() - wh).toBeGreaterThan(600);
  });

  it('refuses a target it cannot hold, and a circuit that is not there', () => {
    const { biz, pc } = pair();
    expect(setAirCon(biz, { on: true })).toMatchObject({ ok: false });
    biz.money = 1_000_000;
    pc.purchase('aircon1');
    expect(setAirCon(biz, { targetC: 12 })).toMatchObject({ ok: false });
    expect(setAirCon(biz, { circuit: 'rack' })).toMatchObject({ ok: false });
    expect(biz.site.climate.airCon).toMatchObject({ on: true, targetC: 25, circuit: 'room' });
  });

  it('stops with its circuit: the room gets hot, and the machines say so', () => {
    const { biz, server } = pair(true);
    biz.money = 1_000_000;
    biz.first.purchase('aircon1');
    setAirCon(biz, { circuit: 'room' });
    setBreaker(biz, 'room', false);
    run(biz, [0, 2000], 6000);
    expect(biz.site.climate.airC).toBeGreaterThan(29);
    expect(siteWarnings(server).map((w) => w.kind)).toContain('room');
  });
});

/** So many minutes in the accounts, each with this income. */
const minutes = (n: number, income: number): Row[] =>
  Array.from({ length: n }, () => ({
    income: [income],
    power: 1,
    net: 0,
    ads: 0,
    parts: 0,
    busy: 0,
    done: [],
    lost: [],
    failed: [],
  }));

/** So many ticks in which the machines deliver this part of what the best flat does. */
function work(biz: Business, part: number, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    biz.site.power.delivered += part;
    tickSite(biz);
  }
}
const goalOf = (biz: Business): unknown => roomSnap(biz).power.full;

describe('the last goal', () => {
  it('comes from minutes of good work, not from a peak, and only once', () => {
    const { biz } = pair(true);
    biz.trade.s.rows.push(...minutes(5, 100));
    const said = (): number => notes(biz).filter((t) => t.startsWith('the last goal')).length;
    work(biz, GOAL_PART * 2, 500);
    expect(goalOf(biz)).toMatchObject({ needs: 'hold', at: null });
    // (a short dip does not start the time again)
    work(biz, GOAL_PART * 0.9, 100);
    expect(goalOf(biz)).toMatchObject({ needs: 'hold', at: null });
    work(biz, GOAL_PART * 2, 600);
    expect(biz.site.power.fullAt).not.toBeNull();
    work(biz, 0, 3000);
    expect(biz.site.power.part).toBeLessThan(0.01);
    work(biz, GOAL_PART * 2, 3000);
    expect(said()).toBe(1);
  });

  it('starts the time again when the room gets worse, and watts alone bring nothing', () => {
    const { biz } = pair(true);
    biz.trade.s.rows.push(...minutes(5, 100));
    work(biz, GOAL_PART * 2, 600);
    work(biz, 0, 600);
    expect(biz.site.power.held).toBe(0);
    run(biz, [1600, 1800], 2400);
    expect(goalOf(biz)).toMatchObject({ needs: 'more', at: null });
  });

  it('waits for a steady income', () => {
    const { biz } = pair(true);
    biz.trade.s.rows.push(...minutes(9, 100), ...minutes(1, 0), ...minutes(3, 100));
    work(biz, GOAL_PART * 2, 2400);
    expect(goalOf(biz)).toMatchObject({ needs: 'profit', minutes: 3, goalMinutes: 5, at: null });
    biz.trade.s.rows.push(...minutes(2, 100));
    work(biz, GOAL_PART * 2, 1);
    expect(biz.site.power.fullAt).not.toBeNull();
  });

  it('is no goal of the sandbox', () => {
    const { biz } = pair(true);
    biz.trade.s.rows.push(...minutes(5, 100));
    Object.assign(biz, { sandbox: true });
    work(biz, GOAL_PART * 2, 2400);
    expect(biz.site.power.fullAt).toBeNull();
  });
});

describe('the shop', () => {
  it('sells one of each, and takes the offer away', () => {
    const { biz, pc } = pair();
    biz.money = 1950;
    const sold = (): string[] =>
      pc
        .extraOffers()
        .filter((o) => o.kind === 'room')
        .map((o) => o.id);
    expect(sold()).toStrictEqual(['circuit20', 'aircon1', 'aircon2']);
    expect(pc.purchase('circuit20').ok).toBe(true);
    expect([biz.money, biz.site.power.wallCircuit]).toStrictEqual([1500, true]);
    expect(pc.purchase('circuit20').ok).toBe(false);
    pc.purchase('aircon1');
    expect([biz.money, sold()]).toStrictEqual([0, ['aircon2']]);
  });

  it('takes the old air conditioner back for a better one, which keeps the settings', () => {
    const { biz, pc } = pair();
    biz.money = 5000;
    pc.purchase('aircon1');
    setAirCon(biz, { targetC: 22, on: false });
    pc.purchase('aircon2');
    expect(biz.money).toBe(1200);
    expect(notes(biz)).toContain('the shop took the old split air conditioner back for $1200');
    expect(biz.site.climate.airCon).toMatchObject({ model: 'aircon2', on: false, targetC: 22, circuit: 'room' });
  });
});
