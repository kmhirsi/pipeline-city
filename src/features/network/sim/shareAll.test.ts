// The router shares all clients out (sharing.ts, dispatch.ts): when it begins, whom it passes over, the split by hand and the load balancer beside it, the save, and
// the advice on both (split.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { fleetRig } from '@/worker/game/fleet.testkit';
import { Game } from '@/worker/game/game';
import { sharedRig } from '@/worker/game/rack.testkit';
import { handleMessage, newHost } from '@/worker/host';
import { ECONOMY } from '../../economy/sim/economy';
import { idleWork, suggestedSplit } from './split';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const offers = (g: Game, template: string, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.enqueue({ template, scale: 1, net: true });
  }
};
const run = (g: Game, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    g.advanceBaseTick();
  }
};
const delivered = (fleet: readonly Game[]): number[] => fleet.map((g) => g.netCount.delivered);
/** The jobs of each machine, from the moment that they come in. */
const holds = (fleet: readonly Game[]): number[] => fleet.map((g) => g.reserved());

/** Two PCs on the network. */
function pair(): { a: Game; b: Game; fleet: Game[] } {
  const fleet = fleetRig(['pc']);
  return { a: must(fleet[0], 'PC 1'), b: must(fleet[1], 'PC 2'), fleet };
}
const SHARED = 'is on the network: the router shares all clients now';
const notes = (g: Game): string[] => g.log.map((e) => e.text).filter((t) => t.endsWith(SHARED));

describe('the router shares all clients', () => {
  it('from the moment that a second machine is on the network, and says so once', () => {
    const one = new Game({ seed: 1, preassembled: true });
    expect(one.biz.room.sharing).toBe('wait');
    const { a, b } = pair();
    expect(a.biz.room.sharing).toBe('on');
    expect(notes(a)).toStrictEqual([`${b.name} ${SHARED}`]);
    b.powerButton();
    run(a, 5);
    b.powerButton();
    run(a, 400);
    expect(b.linkUsable).toBe(true);
    expect(notes(a)).toHaveLength(1);
  });

  it('gives every type to both PCs, in turn', () => {
    const { a, b, fleet } = pair();
    offers(a, 'web.page', 4);
    offers(a, 'cli.log', 4);
    run(a, 900);
    expect(delivered(fleet)).toStrictEqual([4, 4]);
    expect(b.machineSummary().clients).toContain('web');
    expect(b.machineSummary().clients).toContain('everyday');
  });

  it('passes over a machine with no link', () => {
    const { a, b, fleet } = pair();
    b.powerButton();
    offers(a, 'cli.log', 4);
    run(a, 900);
    expect(delivered(fleet)).toStrictEqual([4, 0]);
  });

  it('passes over a machine that lacks a part for the job, and says that it gets none of the type', () => {
    const { a, b, fleet } = pair();
    a.powerButton();
    for (const stick of a.board.devices.filter((d) => d.spec.startsWith('ram'))) {
      a.uninstall(stick.id);
    }
    for (const id of ['ram3', 'tpm1']) {
      a.purchase(id);
      const { id: part } = must(
        a.inventory.find((i) => i.spec === id),
        id,
      );
      expect([id, a.install(part)]).toMatchObject([id, { ok: true }]);
    }
    a.powerButton();
    run(a, 400);
    offers(a, 'secure.sign', 4);
    run(a, 1500);
    expect(delivered(fleet)[1]).toBe(0);
    expect(delivered(fleet)[0]).toBeGreaterThan(0);
    expect(b.machineSummary().clients).not.toContain('secure');
    expect(a.machineSummary().clients).toContain('secure');
  });

  it('passes over a machine with no free place', () => {
    const { a, b, fleet } = pair(),
      slots = must(b.os, 'its OS').queueSlots;
    offers(a, 'cli.log', 60);
    for (let i = 0; i < 300; i++) {
      a.advanceBaseTick();
      expect(Math.max(...holds(fleet))).toBeLessThanOrEqual(slots);
    }
    expect(Math.min(...delivered(fleet))).toBeGreaterThan(0);
  });
});

describe('the split by hand', () => {
  it('counts as soon as the player sends a type to a machine, and the sharing comes back in one press', () => {
    const { a, b } = pair();
    b.setPort('web');
    expect(a.biz.room.sharing).toBe('hand');
    expect(b.machineSummary().clients).toStrictEqual(['web']);
    expect(a.setSharing(true)).toStrictEqual({ ok: true });
    expect(b.machineSummary().clients.length).toBeGreaterThan(1);
    // (his own split waits for him)
    a.setSharing(false);
    expect(b.machineSummary().clients).toStrictEqual(['web']);
  });

  it('starts as suggested when the player has made none, so no machine stands idle', () => {
    const { a, b } = pair(),
      split = suggestedSplit(a.biz);
    a.setSharing(false);
    const got = b.machineSummary().clients;
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((t) => split[t].includes(b.id))).toBe(true);
  });

  it('is suggested in one press, over the worker messages', () => {
    const { a, b } = pair(),
      h = newHost();
    h.game = a;
    b.setPort('secure');
    handleMessage(h, { type: 'applySplit' });
    expect(a.biz.room.sharing).toBe('hand');
    expect(b.machineSummary().clients).not.toContain('secure');
    handleMessage(h, { type: 'setSharing', on: true });
    expect(a.biz.room.sharing).toBe('on');
    expect(a.snapshot().sharing?.mode).toBe('on');
  });

  it('needs a second machine and a router', () => {
    const one = new Game({ seed: 1, preassembled: true });
    expect(one.setSharing(true)).toMatchObject({ ok: false, reason: /second machine/u });
    expect(one.applySplit()).toMatchObject({ ok: false, reason: /second machine/u });
    const { a } = pair();
    a.uninstall('router');
    expect(a.setSharing(false)).toMatchObject({ ok: false, reason: /needs a router/u });
  });
});

describe('beside the load balancer', () => {
  it('its machine can go down while all is shared, and its groups count again by hand', () => {
    const { first, host } = sharedRig(),
      { room } = first.biz;
    expect(room.sharing).toBe('hand');
    first.setSharing(true);
    expect(room.groups).toStrictEqual({});
    host.powerButton();
    const others = first.biz.machines.filter((g) => g !== host);
    offers(first, 'web.page', 4);
    run(first, 1500);
    expect(delivered(others).reduce((n, x) => n + x, 0)).toBe(4);
    expect(host.balancerTime()).toBe(0);
    first.setSharing(false);
    expect(room.groups).toStrictEqual({ web: [2, 3] });
  });

  it('sends all clients while all is shared, and the router does it alone at a press: the player can go there and back', () => {
    const { first } = sharedRig(),
      { balancer } = first.biz.room,
      sentIn = (ticks: number): number => {
        balancer.sent = [];
        offers(first, 'cli.log', 3);
        run(first, ticks);
        return balancer.sent.length;
      };
    first.setSharing(true, true);
    expect(sentIn(30)).toBe(3);
    first.setSharing(true, false);
    expect(first.snapshot().rackNet?.balancer).toMatchObject({ off: true, live: false });
    expect(sentIn(30)).toBe(0);
    first.setSharing(true, true);
    expect(sentIn(30)).toBe(3);
  });

  it('sends a kind of job away from a machine that has needed long for it', () => {
    const { first } = sharedRig(),
      [pc, one, two] = first.biz.machines.map((g) => g.id);
    first.setSharing(true, true);
    for (const slow of [must(pc, 'PC 1'), must(two, 'Server 2')]) {
      first.biz.room.balancer.times.learn(slow, { template: 'cli.log', type: 'log', cls: 'cli', scale: 1 }, 2000);
    }
    offers(first, 'cli.log', 3);
    run(first, 30);
    expect(first.biz.room.balancer.sent.map((x) => x.machine)).toStrictEqual([one, one, one]);
    expect(first.biz.room.balancer.sent.some((x) => x.sooner > 1000)).toBe(true);
  });

  it('can be taken off while the router shares: nothing changes for the clients', () => {
    const { first, host } = sharedRig();
    first.setSharing(true);
    expect(host.removeBalancer()).toStrictEqual({ ok: true });
    expect(first.biz.room.sharing).toBe('on');
    expect(first.biz.serversFor('web').length).toBeGreaterThan(1);
  });

  it('the suggested split shares each type between all machines that can do it', () => {
    const { first } = sharedRig();
    expect(suggestedSplit(first.biz).web.length).toBeGreaterThan(1);
  });
});

describe('the save', () => {
  it('keeps the way that is set, and the table under it', () => {
    const { a, b } = pair();
    b.setPort('web');
    a.setSharing(true);
    const back = Game.fromSave(structuredClone(a.toSave())).biz.room;
    expect([back.sharing, back.ports]).toStrictEqual(['on', { web: 2 }]);
  });

  it('from before the sharing keeps the split of the player', () => {
    const { a } = pair(),
      s = structuredClone(a.toSave());
    delete must(s.fleet, 'the business').sharing;
    const old = Game.fromSave(s);
    run(old, 600);
    expect(old.biz.room.sharing).toBe('hand');
    expect(notes(old)).toStrictEqual([]);
    expect(old.biz.serversFor('web')).toStrictEqual([old.biz.first]);
  });

  it('refuses a way that does not exist', () => {
    const s = structuredClone(pair().a.toSave());
    // @ts-expect-error -- a save that somebody changed
    must(s.fleet, 'the business').sharing = 'all';
    expect(() => Game.fromSave(s)).toThrow(/fleet\.sharing/u);
  });
});

describe('the advice', () => {
  it('sends no type to a machine that lacks the part', () => {
    const { a, b } = pair();
    a.biz.lvl = 10;
    const split = suggestedSplit(a.biz);
    expect(split.secure).not.toContain(b.id);
    expect(Object.values(split).every((ids) => ids.length === 1)).toBe(true);
    expect(new Set(Object.values(split).flat()).size).toBe(2);
  });

  it('finds work that waits at one machine while another that can do it has time', () => {
    const { a, b } = pair();
    expect(idleWork(a.biz)).toBeNull();
    b.setPort('data'); // (all the everyday work stays with PC 1)
    offers(a, 'cli.log', 30);
    run(a, 60);
    expect(idleWork(a.biz)).toMatchObject({ client: 'everyday', to: b.id });
    b.powerButton();
    a.advanceBaseTick();
    expect(idleWork(a.biz)).toBeNull();
  });
});
