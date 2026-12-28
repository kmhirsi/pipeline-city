// The second PC: its sale, what comes with it, the clients it brings, and the names of the machines (shop.ts, business.ts, machineKinds.ts).

import { assert, describe, expect, it } from 'vitest';
import { SECOND_PC } from '../../features/economy/sim/machineOffers';
import * as host from '../host';
import type { FromSim, ToSim } from '../protocol';
import { fleetRig } from './fleet.testkit';
import { Game } from './game';
import { placePc } from './site/placeGame';

const start = (sandbox: boolean): host.HostState => {
  const h = host.newHost();
  host.handleMessage(h, { type: 'init', seed: 3, preassembled: true, sandbox });
  return h;
};

const machinesIn = (replies: FromSim[]) => {
  const view = replies.find((m) => m.type === 'snapshot');
  assert(view?.type === 'snapshot', 'a snapshot reply');
  return view.machines;
};

const errorOf = (h: host.HostState, msg: ToSim): string => {
  const [reply] = host.handleMessage(h, msg);
  return reply?.type === 'error' ? reply.message : 'no error';
};

/** A game at this level with this much money. */
const player = (level: number, money: number): Game => {
  const g = new Game({ seed: 3, preassembled: true, startLevel: level });
  g.money = money;
  return g;
};

describe('the second PC in the shop', () => {
  it('opens at level 10, for $900', () => {
    expect(player(9, 1_000_000).purchase('pc2')).toStrictEqual({
      ok: false,
      reason: 'needs Level 10 (Tech Quarter)',
    });
    expect(player(10, 899).purchase('pc2').ok).toBe(false);
    const g = player(10, 900);
    expect(g.purchase('pc2').ok).toBe(true);
    expect([g.money, g.biz.machines.length]).toStrictEqual([0, 2]);
  });

  it('comes off and bare, on a board with a network jack, with a starter kit on the shelf', () => {
    const g = player(10, 50_000);
    const before = g.inventory.length;
    g.purchase('pc2');
    const pc = g.biz.machine(2);
    assert.exists(pc);
    expect([pc.name, pc.powered, pc.board.tier, pc.board.caseTier]).toStrictEqual(['PC 2', false, 1, 1]);
    expect(pc.board.devices.map((d) => d.spec)).toStrictEqual(['display1', 'fan92', 'fan92']);
    expect(g.inventory.slice(before).map((i) => i.spec)).toStrictEqual([...SECOND_PC.kit]);
  });

  it('starts with its kit alone, for a player with no money left', () => {
    const g = player(10, 50_000);
    g.purchase('pc2');
    const pc = g.biz.machine(2);
    assert.exists(pc);
    expect(placePc(pc, 'bench').ok).toBe(true);
    for (const { id } of pc.inventory.slice(-SECOND_PC.kit.length)) {
      expect(pc.install(id).ok).toBe(true);
    }
    for (const cable of pc.missingCables()) {
      pc.connectCable(cable);
    }
    expect(pc.powerButton().ok).toBe(true);
    for (let i = 0; i < 60; i++) {
      g.advanceBaseTick();
    }
    expect(pc.postError).toBeNull();
    expect(pc.powered).toBe(true);
  });

  it('waits in Parts, the view stays, and the shop sells one more', () => {
    const h = start(true);
    const [reply] = host.handleMessage(h, { type: 'purchase', id: 'pc2' });
    assert(reply?.type === 'snapshot', 'a snapshot reply');
    expect([reply.machine, reply.machines.map((m) => m.place)]).toStrictEqual([1, ['desk', null]]);
    expect(reply.snapshot.purchases.map((p) => p.id)).toContain('pc2');
    expect(errorOf(h, { type: 'purchase', id: 'pc2' })).toBe('no error');
    expect(h.business?.machines.map((m) => m.name)).toStrictEqual(['PC 1', 'PC 2', 'PC 3']);
  });

  it('is free in the sandbox', () => {
    const g = new Game({ seed: 3, sandbox: true });
    const { money } = g;
    expect(g.purchase('pc2').ok).toBe(true);
    expect(g.money).toBe(money);
  });

  it('gives the clients a random stream of their own', () => {
    const g = player(10, 50_000);
    expect(g.biz.clientRng).toBe(g.machine.prng);
    g.purchase('pc2');
    expect(g.biz.clientRng).not.toBe(g.machine.prng);
  });
});

/** Two PCs on the network, at a level where everyday, data, web and secure clients come; the player splits them by hand, and all go to the first PC. */
const twoPcs = (): [Game, Game] => {
  // (a plan that is fast enough for each kind of web job at this level)
  const [a, b] = fleetRig(['pc'], { isp: 'isp3', router: 'router2', economy: { baseDemandPerTick: 0.03 } });
  assert.exists(a);
  assert.exists(b);
  a.biz.lvl = 9;
  a.biz.room.sharing = 'hand';
  return [a, b];
};

/** The clients of this class at every tick, on the scale of the mix. */
const weightOf = (g: Game, cls: string): number =>
  g
    .arrivalMix()
    .filter(([c]) => c.id === cls)
    .reduce((sum, [, weight]) => sum + weight, 0);

describe('the clients of two PCs', () => {
  it('come twice as often when the second one takes their type; the types of the first one come as before', () => {
    const [a, b] = twoPcs();
    const one = a.demand(),
      [web1, data1] = [weightOf(a, 'web'), weightOf(a, 'db')];
    b.setPort('web');
    const web = a.demand() - one;
    expect(web).toBeGreaterThan(0);
    expect(web).toBeLessThan(one / 2);
    expect([weightOf(a, 'web'), weightOf(a, 'db')]).toStrictEqual([2 * web1, data1]);
  });

  it('of a type that the second one cannot serve do not come more often: it has no TPM', () => {
    const [a, b] = twoPcs();
    const one = a.demand();
    b.setPort('secure');
    expect(a.demand()).toBeCloseTo(one);
  });

  it('come more often for every type that both can serve while the router shares', () => {
    const [a, b] = twoPcs(),
      one = a.demand(),
      secure = weightOf(a, 'secure');
    for (const type of ['web', 'data', 'everyday'] as const) {
      b.setPort(type);
    }
    const byHand = a.demand();
    a.setSharing(true);
    expect(byHand).toBeGreaterThan(1.5 * one);
    expect(a.demand()).toBeCloseTo(byHand);
    expect(weightOf(a, 'secure')).toBe(secure);
  });

  it('come as with one PC while the second one is off the network', () => {
    const [a, b] = twoPcs();
    const one = a.demand();
    b.setPort('web');
    b.powerButton();
    a.advanceBaseTick();
    expect(b.linkUsable).toBe(false);
    expect(a.demand()).toBeCloseTo(one);
  });
});

describe('naming a machine', () => {
  it('names the machine the message is for, and the save keeps it', () => {
    const h = start(true);
    host.handleMessage(h, { type: 'purchase', id: 'pc2' });
    host.handleMessage(h, { type: 'nameMachine', name: '  Big one ', machine: 2 });
    host.handleMessage(h, { type: 'nameMachine', name: 'Desk' });
    expect(errorOf(h, { type: 'nameMachine', name: '   ' })).toMatch(/1 to 24 characters/u);
    expect(errorOf(h, { type: 'nameMachine', name: 'x'.repeat(25) })).toMatch(/1 to 24 characters/u);
    const [saved] = host.handleMessage(h, { type: 'requestSave' });
    assert(saved?.type === 'saved', 'a save');
    const replies = host.handleMessage(host.newHost(), { type: 'init', save: saved.save });
    expect(machinesIn(replies).map((m) => m.name)).toStrictEqual(['Desk', 'Big one']);
  });
});
