// The second PC: its sale, what comes with it, the clients it brings, and the names of the machines (shop.ts, business.ts, machineKinds.ts).

import { assert, describe, expect, it } from 'vitest';
import { SECOND_PC } from '../../features/economy/sim/machineOffers';
import * as host from '../host';
import type { FromSim, ToSim } from '../protocol';
import { fleetRig } from './fleet.testkit';
import { Game } from './game';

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
  it('opens at level 10, for $65,000', () => {
    expect(player(9, 1_000_000).purchase('pc2')).toStrictEqual({
      ok: false,
      reason: 'needs Level 10 (Tech Quarter)',
    });
    expect(player(10, 64_999).purchase('pc2').ok).toBe(false);
    const g = player(10, 65_000);
    expect(g.purchase('pc2').ok).toBe(true);
    expect([g.money, g.biz.machines.length]).toStrictEqual([0, 2]);
  });

  it('comes off and bare, on a board with a network jack, with a starter kit on the shelf', () => {
    const g = player(10, 65_000);
    const before = g.inventory.length;
    g.purchase('pc2');
    const pc = g.biz.machine(2);
    assert.exists(pc);
    expect([pc.name, pc.powered, pc.board.tier, pc.board.caseTier]).toStrictEqual(['PC 2', false, 1, 1]);
    expect(pc.board.devices.map((d) => d.spec)).toStrictEqual(['display1', 'fan92', 'fan92']);
    expect(g.inventory.slice(before).map((i) => i.spec)).toStrictEqual([...SECOND_PC.kit]);
  });

  it('starts with its kit alone, for a player with no money left', () => {
    const g = player(10, 65_000);
    g.purchase('pc2');
    const pc = g.biz.machine(2);
    assert.exists(pc);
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

  it('is in view once it stands there, and leaves the shop: the room has a place for two', () => {
    const h = start(true);
    const [reply] = host.handleMessage(h, { type: 'purchase', id: 'pc2' });
    assert(reply?.type === 'snapshot', 'a snapshot reply');
    expect(reply.machine).toBe(2);
    expect(reply.snapshot.purchases.map((p) => p.id)).not.toContain('pc2');
    expect(errorOf(h, { type: 'purchase', id: 'pc2' })).toBe('purchase pc2: "pc2" is not for sale');
  });

  it('is free in the sandbox', () => {
    const g = new Game({ seed: 3, sandbox: true });
    const { money } = g;
    expect(g.purchase('pc2').ok).toBe(true);
    expect(g.money).toBe(money);
  });

  it('gives the clients a random stream of their own', () => {
    const g = player(10, 65_000);
    expect(g.biz.clientRng).toBe(g.machine.prng);
    g.purchase('pc2');
    expect(g.biz.clientRng).not.toBe(g.machine.prng);
  });
});

describe('the clients of two PCs', () => {
  it('come twice as often once the router sends some to the second one, while it is on the network', () => {
    const [a, b] = fleetRig(['pc']);
    assert.exists(a);
    assert.exists(b);
    const one = a.demand();
    b.setPort('web');
    expect(a.demand()).toBeCloseTo(2 * one);
    b.powerButton();
    a.advanceBaseTick();
    expect(b.linkUsable).toBe(false);
    expect(a.biz.serving).toBe(1);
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
