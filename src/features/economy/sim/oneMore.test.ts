import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../board/sim/requireDefined';
import type { Game } from '@/worker/game/game';
import { sharedRig } from '@/worker/game/rack.testkit';
import { netRig } from '@/worker/game/testkit';
import { copyPlanOf } from './copyMachine';
import { LOW_PC } from './machineOffers';
import { newPc } from './newPc/newPc';
import { oneMore } from './oneMore';

const pc = (): Game => {
  const g = netRig('ssd1');
  g.money = 1_000_000;
  return g;
};

describe('one more like this', () => {
  it('buys, builds, places, connects and starts it in one go, at the price of the plan', () => {
    const g = pc(),
      { total } = copyPlanOf(g);
    expect(oneMore(g)).toStrictEqual({ ok: true, machine: 2 });
    const made = requireDefined(g.biz.machines[1], 'no copy');
    expect([made.powered, made.place, g.money]).toStrictEqual([true, 'bench', 1_000_000 - total]);
    expect(made.missingCables()).toStrictEqual([]);
    expect(g.dealSnap().deal).toMatchObject({ kind: 'buy', name: 'PC 2', money: total, whole: true });
    expect(g.dealSnap().deal?.off).toBeUndefined();
  });

  it('goes back with all that it brought, and the parts that it took from Parts lie there again', () => {
    const g = pc();
    g.inventory.push({ id: 'spare', spec: 'ssd1' });
    const parts = g.inventory.map((i) => i.id);
    oneMore(g);
    expect(g.inventory.map((i) => i.id)).not.toContain('spare');
    g.advanceBaseTick();
    expect(g.undoDeal()).toStrictEqual({ ok: true });
    expect(g.biz.machines).toStrictEqual([g]);
    expect(g.biz.inView).toBe(g);
    expect(g.money).toBe(1_000_000);
    expect(g.inventory.map((i) => i.id).toSorted()).toStrictEqual(parts.toSorted());
  });

  it('stays once the player has changed it', () => {
    const g = pc();
    oneMore(g);
    const made = requireDefined(g.biz.machines[1], 'no copy');
    made.powerButton();
    made.uninstallOs();
    expect(g.undoDeal().ok).toBe(false);
    expect(g.biz.machines).toHaveLength(2);
  });

  it('shares the clients of the original through the load balancer, and gives them back', () => {
    const { first, fleet } = sharedRig(),
      from = requireDefined(fleet.at(-1), 'no server'),
      { web = [] } = first.biz.room.balancer.groups;
    expect(oneMore(from).ok).toBe(true);
    const made = requireDefined(first.biz.machines.at(-1), 'no copy');
    expect(first.biz.room.balancer.groups).toStrictEqual({ web: [...web, made.id] });
    expect(first.undoDeal().ok).toBe(true);
    expect(first.biz.room.balancer.groups).toStrictEqual({ web });
    expect(first.biz.site.racks.gearOf('half')).toHaveLength(3);
  });

  it('is refused like a copy, and nothing is bought', () => {
    const g = pc();
    g.money = 10;
    expect(oneMore(g)).toMatchObject({ ok: false });
    expect([g.money, g.biz.machines.length]).toStrictEqual([10, 1]);
  });
});

describe('a bare machine from the shop', () => {
  it('goes back to the shop with its parts, until the player builds it', () => {
    const g = pc(),
      waits = g.inventory.length,
      order = { layout: LOW_PC, hand: true };
    newPc(g, order);
    expect(g.dealSnap().deal).toMatchObject({ kind: 'buy', name: 'PC 2', whole: true });
    expect(g.undoDeal().ok).toBe(true);
    expect([g.money, g.biz.machines.length, g.inventory.length]).toStrictEqual([1_000_000, 1, waits]);
    newPc(g, order);
    const made = requireDefined(g.biz.machines[1], 'no PC'),
      cpu = g.inventory.findLast((i) => i.spec === 'cpu2');
    expect(made.install(requireDefined(cpu, 'no processor').id).ok).toBe(true);
    expect(g.undoDeal().ok).toBe(false);
  });

  it('a rack goes back with its server', () => {
    const g = pc();
    g.cfg.levelGating = false;
    g.purchase('rack1');
    expect(g.biz.machines).toHaveLength(2);
    expect(g.undoDeal().ok).toBe(true);
    expect([g.biz.machines.length, g.biz.site.racks.list.length, g.money]).toStrictEqual([1, 0, 1_000_000]);
  });
});
