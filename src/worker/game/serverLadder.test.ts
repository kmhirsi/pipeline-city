// What a better part of a server gives while it runs: watts and degrees (docs/SERVER_RACK.md "The ladder of server parts").
import { assert, describe, expect, it } from 'vitest';
import { bareServer, fitServer } from './server.testkit';

interface Kit {
  sink?: string;
  fan?: string;
  fans?: number;
  psu?: string;
  card?: string;
}
interface Steady {
  wallW: number;
  cpuC: number;
  cardC: number;
  cardThrottle: number;
}

/** A deep server at full load, after it has settled. */
function settled({ sink = 'heats1', fan = 'fan80s', fans = 5, psu = 'psus2', card }: Kit): Steady {
  const g = bareServer(5);
  const wall = Array.from({ length: fans }, () => fan);
  fitServer(g, [
    'cpus1',
    sink,
    'cpus1',
    sink,
    psu,
    psu,
    'ram3',
    'ram3',
    ...(card === undefined ? [] : [card]),
    ...wall,
  ]);
  const loads = { cpu: 1, ram: 1, display: 0, gpu: 1, npu: 1, storage: 0, nic: 0 };
  for (let i = 0; i < 800; i++) {
    g.thermal.step(g.board, { loads, powered: true, fans: g.fanPower() });
  }
  const at = (slot: string): { tempC: number; throttle: number } => {
    const d = g.board.devices.find((x) => x.slot === slot);
    const st = d && g.thermal.state(d.id);
    return { tempC: st?.tempC ?? 0, throttle: st?.throttle ?? 1 };
  };
  const slot = g.board.devices.find((d) => d.spec === card)?.slot ?? '';
  const { wallW } = g.thermal.power;
  assert.exists(wallW);
  return { wallW, cpuC: at('socket-s0').tempC, cardC: at(slot).tempC, cardThrottle: at(slot).throttle };
}

describe('the tiers of a server at full load', () => {
  const base = settled({});

  it('a better heatsink keeps the processor cooler, and the server takes less', () => {
    const [two, three] = [settled({ sink: 'heats2' }), settled({ sink: 'heats3' })];
    expect(two.cpuC).toBeLessThan(base.cpuC - 2);
    expect(three.cpuC).toBeLessThan(two.cpuC - 1);
    expect(two.wallW).toBeLessThan(base.wallW - 5);
    expect(three.wallW).toBeLessThan(two.wallW);
  });

  it('a better fan holds the same heat with less power', () => {
    const [fast, twin] = [settled({ fan: 'fan80h' }), settled({ fan: 'fan80c' })];
    expect(fast.wallW).toBeLessThan(base.wallW - 3);
    expect(twin.wallW).toBeLessThan(fast.wallW - 3);
    expect(twin.cpuC).toBeLessThan(base.cpuC + 2);
  });

  it('a better supply takes less from the wall for the same work', () => {
    expect(settled({ psu: 'psus3' }).wallW).toBeLessThan(base.wallW - 8);
  });

  it('a card with no fan of its own lives on the fan wall: with one fan it throttles', () => {
    const [good, weak] = [settled({ card: 'gpus1' }), settled({ card: 'gpus1', fans: 1 })];
    expect(good.cardThrottle).toBe(1);
    expect(weak.cardThrottle).toBeLessThan(1);
    expect(weak.cardC).toBeGreaterThan(good.cardC + 10);
  });
});
