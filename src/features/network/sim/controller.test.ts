// The management controller of a server, and the network of the rack in the snapshot (controller.ts, rackNetSnap.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { rackRig } from '@/worker/game/rack.testkit';
import { ticks } from '@/worker/game/server.testkit';
import { netRig } from '@/worker/game/testkit';
import { ECONOMY } from '../../economy/sim/economy';
import type * as rackNetTypes from './rackNetTypes';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const netOf = (g: Game): rackNetTypes.SnapRackNet => must(g.snapshot().rackNet, 'the network of the rack');
const controllerOf = (g: Game): rackNetTypes.SnapController => must(netOf(g).controllers[0], 'a controller');
const pair = (): { pc: Game; server: Game } => {
  const fleet = rackRig({ servers: 1, router: 'router2' });
  return { pc: must(fleet[0], 'PC 1'), server: must(fleet[1], 'Server 1') };
};

describe('the management controller', () => {
  it('reads the sensors of its server', () => {
    const { pc } = pair();
    ticks(pc, 5);
    const { lost, sensors } = controllerOf(pc);
    expect(lost).toBeNull();
    expect(sensors).toMatchObject({ driveBays: 16, fans: { good: 5, dead: 0, bays: 5 } });
    expect(sensors?.fans.speed).toBeGreaterThan(0);
    expect(sensors?.watts).toBeGreaterThan(20);
    expect(sensors?.supplies.map((s) => [s.slot, s.ok, s.cord, s.loadW > 0])).toStrictEqual([
      ['psu-bay0', true, true, true],
      ['psu-bay1', true, true, true],
    ]);
    expect(sensors?.temps.map((t) => t.kind)).toStrictEqual(['cpu', 'ram', 'ram', 'drive']);
    expect(sensors?.drives).toMatchObject([{ state: 'good' }]);
  });

  it('names a part that dies soon and its sign, and a dead part no more', () => {
    const { pc, server } = pair();
    const fan = must(
      server.board.devices.find((d) => d.slot === 'fan-bay2'),
      'a fan',
    );
    expect(controllerOf(pc).sensors).toMatchObject({ failing: [], sets: [] });
    fan.worn = 0.5;
    expect(controllerOf(pc).sensors?.failing).toStrictEqual([{ place: 'fan bay 3', sign: 'it turns 25% too slow' }]);
    fan.burnt = true;
    expect(controllerOf(pc).sensors).toMatchObject({ failing: [], fans: { dead: 1 } });
  });

  it('switches its server off and on again: it runs on standby power', () => {
    const { pc, server } = pair();
    expect(server.remote('on')).toStrictEqual({ ok: false, reason: 'Server 1 is on already' });
    expect(server.remote('off')).toMatchObject({ ok: true });
    expect(server.powered).toBe(false);
    expect(controllerOf(pc)).toMatchObject({ lost: null, sensors: { fans: { speed: 0 } } });
    expect(server.remote('restart')).toStrictEqual({ ok: false, reason: 'Server 1 is off already' });
    expect(server.remote('on')).toMatchObject({ ok: true });
    expect(server.remote('restart')).toStrictEqual({ ok: true });
    expect(server.powered).toBe(true);
  });

  it('turns the light on the front on and off', () => {
    const { pc, server } = pair();
    server.remote('light');
    expect(controllerOf(pc).light).toBe(true);
    server.remote('light');
    expect(controllerOf(pc).light).toBe(false);
  });

  it('does not answer without power at a cord, or without its cable', () => {
    const { pc, server } = pair();
    server.remote('off');
    for (const bay of ['psu-bay0', 'psu-bay1']) {
      server.disconnectCable(`cord:${bay}`);
    }
    expect(controllerOf(pc)).toMatchObject({ lost: 'no supply of the server has power', sensors: null });
    expect(server.remote('on')).toStrictEqual({
      ok: false,
      reason: 'the controller of Server 1 does not answer: no supply of the server has power',
    });
    expect(pc.remote('off')).toStrictEqual({ ok: false, reason: 'PC 1 has no management controller' });
  });
});

describe('the network of the rack in the snapshot', () => {
  it('has the ports of the switch: the uplink, the server and its controller', () => {
    const { pc } = pair();
    const [sw] = netOf(pc).switches;
    expect(sw?.ports).toHaveLength(28);
    expect(sw?.ports.map((p) => p.up).lastIndexOf(true)).toBe(2);
    expect(sw?.ports.filter((p) => p.up)).toHaveLength(3);
    expect(sw?.offers).toStrictEqual({
      cable: { price: 250, block: null },
      modules: { price: 4000, block: 'the router has no jack faster than 1000 Mbit/s' },
    });
    expect(netOf(pc).router).toStrictEqual({ ports: 4, used: 2 });
  });

  it('says whose each port is: a server has one for its data and one for its controller', () => {
    const { pc, server } = pair(),
      its = netOf(pc).switches[0]?.ports.filter((p) => p.machine === server.id);
    expect(its).toHaveLength(2);
    expect(its?.filter((p) => p.managed === true)).toHaveLength(1);
  });

  it('is not there for one PC', () => {
    expect(netRig('ssd1').snapshot().rackNet).toBeUndefined();
  });
});
