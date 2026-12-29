// Play with a type of client on several machines (dispatch.ts, traffic.ts, uplinkMeter.ts): who gets the clients, a machine that goes down, and the full uplink.

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { sharedRig, untilLinked } from '@/worker/game/rack.testkit';
import { ticks } from '@/worker/game/server.testkit';
import { ECONOMY } from '../../economy/sim/economy';
import { BALANCER } from './balancer';
import { cableHop, uplinkHop } from './traffic';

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
const delivered = (fleet: readonly Game[]): number[] => fleet.map((g) => g.netCount.delivered);
const sum = (fleet: readonly Game[]): number => delivered(fleet).reduce((a, b) => a + b, 0);
const notes = (g: Game): string[] => g.log.filter((e) => e.kind === 'net').map((e) => e.text);
/** Runs until so many jobs are delivered. */
const untilDelivered = (fleet: readonly Game[], n: number): void => {
  for (let i = 0; i < 1500 && sum(fleet) < n; i++) {
    fleet[0]?.advanceBaseTick();
  }
  expect(sum(fleet)).toBe(n);
};

/** Runs until the machine has so many jobs on its drive. */
const untilWaiting = (g: Game, n: number): void => {
  for (let i = 0; i < 200 && g.spool.length < n; i++) {
    g.biz.first.advanceBaseTick();
  }
  expect(g.spool.length).toBeGreaterThanOrEqual(n);
};

/** The most that each hop carried, with this uplink and big pages on two servers. */
const peaks = (parts: readonly ('cable' | 'modules')[]) => {
  const { fleet, first } = sharedRig({ isp: 'isp5', router: 'router4' }),
    gear = must(first.biz.site.racks.gearOf('half')[0], 'the switch');
  for (const part of parts) {
    expect(first.buyUplink(gear.id, part)).toStrictEqual({ ok: true });
  }
  web(first, 10, 4);
  const most = { uplink: 0, cable: 0, over: false, held: 0 };
  for (let i = 0; i < 250; i++) {
    ticks(first, 1);
    const hops = first.biz.room.traffic?.hops;
    const used = (id: string): number => hops?.get(id)?.used ?? 0;
    most.uplink = Math.max(most.uplink, used(uplinkHop(gear.id, 'up')));
    most.cable = Math.max(most.cable, ...fleet.map((g) => used(cableHop(g.id, 'up'))));
    most.over ||= [...(hops?.values() ?? [])].some((h) => h.used > h.mbps + 1e-6);
    most.held = Math.max(most.held, hops?.get(uplinkHop(gear.id, 'up'))?.held ?? 0);
  }
  return most;
};

describe('the load balancer at work', () => {
  it('shares the clients of a type out, and leaves the others where they were', () => {
    const { fleet, first } = sharedRig();
    web(first, 8);
    first.enqueue({ template: 'cli.log', scale: 1, net: true });
    untilDelivered(fleet, 9);
    const [pc, ...servers] = delivered(fleet);
    expect(pc).toBe(1);
    expect(servers.reduce((a, b) => a + b, 0)).toBe(8);
    expect(Math.min(...servers)).toBeGreaterThan(1);
    expect(fleet.map((g) => g.machineSummary().clients.includes('web'))).toStrictEqual([false, true, true]);
  });
});

describe('a machine that goes down', () => {
  it('is left out after two looks, and comes back', () => {
    const { fleet, first } = sharedRig();
    const two = must(fleet[2], 'Server 2');
    two.powerButton();
    ticks(first, BALANCER.checkEvery * BALANCER.fall + 1);
    expect(notes(first)).toContain('the load balancer leaves Server 2 out: it does not answer');
    web(first, 3);
    untilDelivered(fleet, 3);
    expect(delivered(fleet)).toStrictEqual([0, 3, 0]);
    two.powerButton();
    untilLinked(fleet);
    ticks(first, BALANCER.checkEvery * BALANCER.rise + 1);
    expect(notes(first)).toContain('the load balancer sends clients to Server 2 again');
  });

  it('gives its waiting jobs to the others: they end while it is still off', () => {
    const { fleet, first } = sharedRig(),
      two = must(fleet[2], 'Server 2');
    web(first, 10, 4);
    untilWaiting(two, 3);
    const had = two.spool.length;
    two.powerButton();
    ticks(first, BALANCER.checkEvery * BALANCER.fall + 1);
    expect(two.spool).toStrictEqual([]);
    expect(first.snapshot().rackNet?.balancer?.minute.saved).toBe(had);
    const done = two.netCount.delivered;
    untilDelivered(fleet, 10);
    expect(two.netCount.delivered).toBe(done);
  });

  it('the router shares the group in turn while the machine of the load balancer is off', () => {
    const { fleet, first, host } = sharedRig();
    host.powerButton();
    ticks(first, 1);
    web(first, 4);
    untilDelivered(fleet, 4);
    expect(delivered(fleet)).toStrictEqual([0, 0, 4]);
  });
});

describe('the cables that the machines share', () => {
  it('no cable carries more than its speed, and the uplink holds the rest back', () => {
    const slow = peaks([]);
    expect(slow.over).toBe(false);
    expect(slow.uplink).toBeCloseTo(1000);
    expect(slow.held).toBeGreaterThan(0);
  });

  it('a faster uplink takes more than the jack of one machine: the files go straight to each machine, not through the load balancer', () => {
    const fast = peaks(['modules']);
    expect(fast.over).toBe(false);
    expect(fast.uplink).toBeGreaterThan(1000);
    expect(fast.cable).toBeLessThanOrEqual(1000 + 1e-6);
  });
});
