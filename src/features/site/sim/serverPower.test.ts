// Real servers on the room's power: two supplies on two circuits, the battery supply of their rack, and the cut of the power company (SITE.md).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { serverRig, ticks } from '@/worker/game/server.testkit';
import type { GearKind, RackId } from '@/worker/game/site/racks';
import { ECONOMY } from '../../economy/sim/economy';
import { setBatteryCircuit, setBreaker, setFeed } from './siteCommands';
import { roomSnap } from './siteSnap';
import { tickSite } from './siteTick';
import { siteWarnings } from './siteWarnings';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

/** A server that runs with two supplies, in this rack with this gear. The wall circuit is there for the full rack. */
function rack(id: RackId, gear: GearKind[] = []): Game {
  const g = serverRig();
  const { site } = g.biz;
  site.racks.place('half');
  site.racks.place('full');
  for (const kind of gear) {
    site.racks.add({ kind }, { rack: id });
  }
  expect(site.racks.add({ kind: 'server', machine: g.id }, { rack: id }).ok).toBe(true);
  site.power.wallCircuit = id === 'full';
  ticks(g, 5);
  return g;
}

const wattsOf = (g: Game): [number, number] => {
  const [room, wall] = roomSnap(g.biz).power.circuits;
  const of = (c: typeof room): number =>
    c?.loads.filter((l) => l.machine === g.id).reduce((sum, l) => sum + l.watts, 0) ?? 0;
  return [of(room), of(wall)];
};

const notes = (g: Game): string => g.biz.log.map((e) => e.text).join('\n');

describe('a server with a supply on each circuit', () => {
  it('takes half of its power from each one', () => {
    const g = rack('full');
    const [room, wall] = wattsOf(g);
    expect(room).toBeGreaterThan(10);
    expect(room).toBeCloseTo(wall, 5);
    expect(g.fedBays()).toStrictEqual(new Set(['psu-bay0', 'psu-bay1']));
  });

  it.each(['room', 'rack'] as const)('goes on when the breaker of the %s circuit is off, on its other supply', (id) => {
    const g = rack('full');
    expect(setBreaker(g.biz, id, false).ok).toBe(true);
    ticks(g, 30);
    expect(g.powered).toBe(true);
    expect(g.fedBays()?.size).toBe(1);
    const [room, wall] = wattsOf(g);
    expect(Math.min(room, wall)).toBe(0);
    expect(Math.max(room, wall)).toBeCloseTo(g.wallW, 5);
  });

  it('is off when both are, and starts by itself when one is back', () => {
    const g = rack('full');
    setBreaker(g.biz, 'room', false);
    setBreaker(g.biz, 'rack', false);
    expect(g.powered).toBe(false);
    expect(g.cutReason()).toContain('the breaker of the');
    setBreaker(g.biz, 'rack', true);
    expect(g.powered).toBe(true);
  });

  it('moves a cord while it runs, and never the last one with power', () => {
    const g = rack('full');
    const to = (supply: number, outlet: 'room' | 'rack') => setFeed(g.biz, { machine: g.id, supply, outlet });
    expect(to(0, 'room')).toStrictEqual({ ok: true });
    expect(to(0, 'rack')).toStrictEqual({ ok: true });
    setBreaker(g.biz, 'room', false);
    expect(to(0, 'room')).toMatchObject({ ok: false });
  });
});

describe('the battery supply of a rack', () => {
  it('carries what hangs on it when its circuit goes dark, until its cells are empty', () => {
    const g = rack('half', ['battery', 'switch']);
    const { power } = g.biz.site;
    ticks(g, 5);
    expect(roomSnap(g.biz).power.batteries).toMatchObject([
      { rack: 'half', mode: 'line', charge: 1, circuits: ['room'] },
    ]);
    expect(power.loads.half.map((l) => l.kind)).toStrictEqual(['machine', 'gear']);
    setBreaker(g.biz, 'room', false);
    ticks(g, 60);
    expect([g.powered, g.biz.first.powered]).toStrictEqual([true, false]);
    expect(roomSnap(g.biz).power.batteries[0]).toMatchObject({ mode: 'battery' });
    expect(siteWarnings(g).map((w) => w.text)).toStrictEqual([expect.stringContaining('runs on the battery supply')]);
    expect(notes(g)).toContain('the battery supply of the half rack carries');
    must(power.battery('half'), 'the battery').charge = 0.001;
    ticks(g, 60);
    expect([g.powered, power.waiting.has(g.id)]).toStrictEqual([false, true]);
    expect(notes(g)).toContain('is empty: what hangs on it is off');
    expect(g.cutReason()).toContain('the breaker of the room circuit is off');
  });

  it('fills its cells when its circuit is back, and its server starts by itself', () => {
    const g = rack('half', ['battery']);
    const charge = (): number | undefined => g.biz.site.power.battery('half')?.charge;
    setBreaker(g.biz, 'room', false);
    ticks(g, 600);
    const low = must(charge(), 'the battery');
    expect(low).toBeLessThan(0.98);
    setBreaker(g.biz, 'room', true);
    ticks(g, 120);
    expect(charge()).toBeGreaterThan(low);
    expect(roomSnap(g.biz).power.batteries[0]).toMatchObject({ mode: 'charging' });
    const [onRoom] = roomSnap(g.biz).power.circuits;
    expect(onRoom?.loads.find((l) => l.kind === 'battery')?.watts).toBeGreaterThan(150);
  });

  it('sold while it carries its server: the server is off, and starts by itself when the circuit is back', () => {
    const g = rack('half', ['battery']);
    setBreaker(g.biz, 'room', false);
    ticks(g, 1);
    expect(g.powered).toBe(true);
    const battery = must(g.biz.site.racks.gearOf('half')[0], 'the battery');
    expect(g.rackRemove(battery.id).ok).toBe(true);
    ticks(g, 2);
    expect(g.powered).toBe(false);
    setBreaker(g.biz, 'room', true);
    expect(g.powered).toBe(true);
  });

  it('lets go at once of a load that is too much for its cells', () => {
    const g = rack('half', ['battery']);
    const { power } = g.biz.site;
    power.loads.half = [];
    setBreaker(g.biz, 'room', false);
    const battery = power.battery('half');
    g.wallW = 1500;
    tickSite(g.biz);
    expect(battery).toMatchObject({ shut: true });
    expect(g.powered).toBe(false);
  });

  it('carries a server through the cut of the power company, and lets the PC go', () => {
    const g = rack('half', ['battery']);
    const { biz } = g;
    Object.assign(biz.first.cfg, { powerRatePerWh: 0.15 });
    biz.first.unpaid = 1e9;
    biz.first.unpaidSince = -1e9;
    ticks(g, 2);
    expect([biz.room.powerCut, g.powered, biz.first.powered]).toStrictEqual([true, true, false]);
    expect(g.cutReason()).toBeNull();
    expect(biz.first.cutReason()).toContain('the power company cut the wall');
  });

  it('has a cord that goes to the other circuit in the full rack', () => {
    const g = rack('full', ['battery']);
    expect(roomSnap(g.biz).power.batteries).toMatchObject([{ circuit: 'rack', circuits: ['room', 'rack'] }]);
    expect(setBatteryCircuit(g.biz, 'full', 'room')).toStrictEqual({ ok: true });
    expect(setBatteryCircuit(g.biz, 'half', 'room')).toMatchObject({ ok: false });
    ticks(g, 1);
    expect(roomSnap(g.biz).power.batteries).toMatchObject([{ circuit: 'room' }]);
  });
});

describe('a server at rest', () => {
  it('takes 100 W and more: its board, its fans and its supplies never rest', () => {
    const g = rack('half');
    ticks(g, 300);
    expect(g.wallW).toBeGreaterThan(100);
    expect(g.wallW).toBeLessThan(150);
  });
});

describe('the air of the room', () => {
  it('is what a server takes in at its front', () => {
    const g = rack('half');
    g.biz.site.climate.airC = 33;
    expect(g.inletC()).toBe(33);
    ticks(g, 1);
    expect(g.thermal.ambientC).toBeGreaterThan(32);
  });
});
