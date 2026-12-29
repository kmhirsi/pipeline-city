// The load balancer as the player has it (balancerGame.ts): bought, put on a machine, its groups and the save. `sharing.long.test.ts` plays with it.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { must } from '@/core/sim/must';
import { Game } from '@/worker/game/game';
import { rackRig, sharedRig } from '@/worker/game/rack.testkit';
import { ticks } from '@/worker/game/server.testkit';
import { ECONOMY } from '../../economy/sim/economy';
import { BALANCER, balancerBytes } from './balancer';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const web = (g: Game, n: number, scale = 1): void => {
  for (let i = 0; i < n; i++) {
    g.enqueue({ template: 'web.page', scale, net: true });
  }
};
const reasonOf = (r: { ok: boolean; reason?: string }): string | undefined => r.reason;

describe('the load balancer on its machine', () => {
  it('is bought once, holds memory, and needs OS 2', () => {
    const fleet = rackRig({ servers: 1, more: ['ram3'] }),
      [pc, server] = [must(fleet[0], 'PC 1'), must(fleet[1], 'Server 1')],
      { money } = pc,
      ram = server.installedRamBytes();
    expect(reasonOf(pc.installBalancer())).toBe('needs OS 2 or later');
    expect(reasonOf(pc.setGroup('web', [1, 2]))).toBe(
      'the router can send a type to one machine only: more need the load balancer',
    );
    expect(server.installBalancer()).toStrictEqual({ ok: true });
    expect(money - pc.money).toBe(BALANCER.price);
    expect(ram - server.installedRamBytes()).toBe(balancerBytes(BALANCER.places.large));
    expect(reasonOf(server.installBalancer())).toBe('it is already on Server 1');
    expect(server.removeBalancer()).toStrictEqual({ ok: true });
    expect(server.installedRamBytes()).toBe(ram);
    expect(server.installBalancer()).toStrictEqual({ ok: true });
    expect(money - pc.money).toBe(BALANCER.price);
  });

  it('takes processor time from its machine while connections are open', () => {
    const { first, host } = sharedRig();
    expect(host.balancerTime()).toBe(0);
    web(first, 6);
    ticks(first, 4);
    expect(host.balancerTime()).toBeGreaterThan(0);
    expect(host.balancerTime()).toBeLessThan(0.1);
    expect(host.switchBalancer(false)).toStrictEqual({ ok: true });
    expect(host.balancerTime()).toBe(0);
  });

  it('is refused at level 10 and sold at level 11 for $300', () => {
    const { first, host } = sharedRig();
    host.removeBalancer();
    first.biz.room.balancer.owned = false;
    first.cfg.levelGating = true;
    first.biz.lvl = 10;
    expect(reasonOf(host.installBalancer())).toBe('needs Level 11');
    first.biz.lvl = 11;
    const { money } = first;
    expect(host.installBalancer()).toStrictEqual({ ok: true });
    expect(money - first.money).toBe(300);
  });

  it('stands still where its machine has no memory for it any more, and the OS keeps what it needs', () => {
    const { first, host } = sharedRig();
    host.powerButton();
    for (const stick of host.board.devices.filter((d) => d.spec.startsWith('ram')).slice(1)) {
      host.uninstall(stick.id);
    }
    expect(host.balancerBlock()).toMatch(/^needs 32K of memory beside the OS/u);
    expect(host.balancerRam()).toBe(0);
    expect(first.snapshot().rackNet?.balancer).toMatchObject({ machine: host.id, live: false, most: 0 });
  });

  it('a single machine for a type needs no program: the group is gone', () => {
    const { first, host } = sharedRig();
    expect(first.setGroup('web', [3])).toMatchObject({ ok: true });
    expect(first.biz.room.balancer.groups).toStrictEqual({});
    expect(first.biz.serverFor('web').id).toBe(3);
    expect(first.setGroup('web', [2, 3])).toStrictEqual({ ok: true });
    host.removeBalancer();
    expect(first.biz.room.balancer.groups).toStrictEqual({});
    expect(first.biz.serverFor('web').id).toBe(2);
  });

  it('goes with its groups while the router is out: nobody shares the clients any more', () => {
    const { first, host } = sharedRig();
    expect(first.uninstall('router').ok).toBe(true);
    expect(host.removeBalancer()).toStrictEqual({ ok: true });
    expect(first.biz.room.balancer.groups).toStrictEqual({});
    expect(first.biz.room.ports).toStrictEqual({ web: 2 });
  });

  it('takes its memory from the kernel once', () => {
    const { host } = sharedRig(),
      powerOn = vi.spyOn(host.pch, 'powerOn');
    host.powerCycle();
    expect(powerOn.mock.calls[0]?.[0]).toBe(host.installedRamBytes() / 1024);
  });
});

describe('the save', () => {
  it('keeps the program, its groups and the uplink', () => {
    const { first, host } = sharedRig();
    const gear = must(first.biz.site.racks.gearOf('half')[0], 'the switch');
    first.buyUplink(gear.id, 'cable');
    first.setBalancing('turn');
    host.switchBalancer(false);
    const s = first.toSave();
    expect(s.fleet?.balancer).toMatchObject({ machine: 2, how: 'turn', groups: { web: [2, 3] }, off: true });
    const back = Game.fromSave(structuredClone(s));
    expect(back.biz.room.balancer).toMatchObject({ owned: true, off: true, machine: 2, how: 'turn' });
    expect(back.biz.room.balancer.groups.web).toHaveLength(2);
    expect(back.biz.site.racks.gearOf('half')[0]).toMatchObject({ kind: 'switch', links: 2 });
    expect(back.toSave().fleet).toStrictEqual(s.fleet);
  });

  it('takes one from before the switch, with the machine that had the last client', () => {
    const { first } = sharedRig(),
      s = structuredClone(first.toSave());
    Object.assign(must(s.fleet?.balancer, 'the balancer'), { last: { web: 2 } });
    expect(Game.fromSave(s).biz.room.balancer).toMatchObject({ off: false, how: 'fewest', groups: { web: [2, 3] } });
  });

  it('refuses a group with a machine that is not there', () => {
    const { first } = sharedRig();
    const s = structuredClone(first.toSave());
    must(s.fleet?.balancer, 'the balancer').groups.web = [2, 9];
    expect(() => Game.fromSave(s)).toThrow(/fleet\.balancer/u);
  });
});
