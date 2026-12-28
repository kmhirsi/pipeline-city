// Where the cables of the rack end, and what a faster uplink needs (cabling.ts, uplink.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { rackRig, untilLinked } from '@/worker/game/rack.testkit';
import { ECONOMY } from '../../economy/sim/economy';
import { cabling, jackFault } from './cabling';
import { uplinkPorts } from './switches';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const jacksOf = (g: Game): string[] => [...cabling(g.biz).jacks.values()].map((j) => j.at);
const switchOf = (g: Game) => must(cabling(g.biz).switches[0], 'a switch');
const reasonOf = (r: { ok: boolean; reason?: string }): string | undefined => r.reason;

describe('the cables of the rack', () => {
  it('every server hangs on the switch, and the switch takes one jack of the router', () => {
    const fleet = rackRig({ servers: 3, bare: true, router: 'router2' }),
      first = must(fleet[0], 'PC 1'),
      plan = cabling(first.biz);
    expect(jacksOf(first)).toStrictEqual(['router', 'switch', 'switch', 'switch']);
    expect(plan.router).toStrictEqual({ ports: 4, used: 2 });
    expect(switchOf(first)).toMatchObject({ on: true, links: 1, mbps: 1000, fast: false });
    expect([...plan.jacks.values(), ...plan.managed.values()]).toMatchObject([
      { at: 'router' },
      ...[1, 2, 3, 4, 5, 6].map((port) => ({ at: 'switch', port })),
    ]);
  });

  it('with no switch a server takes a jack of the router, and the fifth cable finds none', () => {
    const fleet = rackRig({ servers: 4, bare: true, noSwitch: true });
    expect(jacksOf(must(fleet[0], 'PC 1'))).toStrictEqual(['router', 'router', 'router', 'router', 'none']);
  });

  it('a server without a jack says why it has no link, and a switch gives it one', () => {
    const fleet = rackRig({ servers: 4, noSwitch: true }),
      last = must(fleet[4], 'Server 4');
    untilLinked(fleet);
    expect(last.link).toMatchObject({
      state: 'no-cable',
      reason: 'the router has no free jack: a switch in the rack has one for each server',
    });
    last.biz.site.racks.add({ kind: 'switch' }, { rack: 'half' });
    expect(last.computeLink().state).not.toBe('no-cable');
    expect(last.netSnap([]).uplinkMbps).toBe(100); // the home router's jacks are no faster
  });
});

describe('the power of the switch', () => {
  it('a dark strip takes the network of the rack down', () => {
    const fleet = rackRig({ servers: 1, bare: true }),
      { biz } = must(fleet[0], 'PC 1');
    biz.site.power.breakers.room.closed = false;
    const { switches, jacks } = cabling(biz);
    expect(switches).toMatchObject([{ on: false }]);
    expect(jackFault(jacks.get(2))).toBe('the switch in the half rack has no power');
  });
});

describe('a faster uplink', () => {
  it('two joined cables double it, modules make it ten times faster', () => {
    const fleet = rackRig({ servers: 1, bare: true, router: 'router3' }),
      g = must(fleet[0], 'PC 1'),
      { id } = switchOf(g),
      { money } = g;
    expect(g.buyUplink(id, 'cable')).toStrictEqual({ ok: true });
    expect(switchOf(g)).toMatchObject({ links: 2, mbps: 2000 });
    expect(uplinkPorts(switchOf(g))).toStrictEqual([0, 1]);
    expect(g.buyUplink(id, 'modules')).toStrictEqual({ ok: true });
    expect(switchOf(g)).toMatchObject({ links: 2, mbps: 20_000, fast: true });
    expect(uplinkPorts(switchOf(g))).toStrictEqual([27, 26]);
    expect(money - g.money).toBe(4250);
    expect(reasonOf(g.buyUplink(id, 'modules'))).toBe('this switch has it already');
    expect(g.rackRemove(id)).toStrictEqual({ ok: true, money: 8200 });
  });

  it('needs a free jack, and a router that is fast enough', () => {
    const fleet = rackRig({ servers: 1, bare: true, router: 'router2' }),
      g = must(fleet[0], 'PC 1'),
      { id } = switchOf(g);
    expect(reasonOf(g.buyUplink(id, 'modules'))).toBe('the router has no jack faster than 1000 Mbit/s');
    expect(reasonOf(g.buyUplink(99, 'cable'))).toBe('an uplink belongs to a switch in the racks');
    g.money = 100;
    expect(reasonOf(g.buyUplink(id, 'cable'))).toBe('needs $250, have $100');
  });
});
