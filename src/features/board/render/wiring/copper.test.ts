import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { busLight } from './buslight';
import { isPowerRun, pairOffset, strandWidth, stretches } from './copper';
import { buildBuses, mkLane } from './routes';
import type { Bus } from './types';

const bus = (b: Partial<Bus>): Bus => ({ id: 'usb', w: 9, lanes: [], ...b });

describe('the copper of a bus', () => {
  it('is as wide as its role asks: power, memory, a signal, a pair', () => {
    const widths = [bus({ id: 'vcore', w: 46 }), bus({ id: 'mem' }), bus({}), bus({ pair: true })].map((b) =>
      strandWidth(b),
    );
    expect(widths).toStrictEqual(widths.toSorted((a, b) => b - a));
    expect(widths[0]).toBe(46);
  });
  it('gives the two strands of a pair a gap, on every bus of the board', () => {
    const pairs = buildBuses().filter((b) => pairOffset(b) > 0);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((b) => 2 * pairOffset(b) > strandWidth(b))).toBe(true);
  });
  it('lights power in one warm colour and data in others', () => {
    const buses = buildBuses(),
      warm = new Set(buses.filter((b) => isPowerRun(b.id)).map((b) => busLight(b.id)));
    expect([...warm]).toStrictEqual([busLight('vcore')]);
    expect([busLight('mem'), busLight('pcie'), busLight('nvme'), busLight('usb')]).not.toContain(busLight('vcore'));
  });
});

describe('the stretches of a lane', () => {
  const lane = mkLane([
    [0, 0],
    [100, 0],
    [100, 100],
  ]);

  it('rounds the bends and keeps the ends', () => {
    const [st, ...more] = stretches(lane);
    const { pts, from, to } = must(st, 'stretch');
    expect(more).toStrictEqual([]);
    expect([from, to]).toStrictEqual([0, 200]);
    expect([pts[0], pts.at(-1)]).toStrictEqual([
      [0, 0],
      [100, 100],
    ]);
    expect(pts).not.toContainEqual([100, 0]);
  });
  it('leaves out what runs under the surface', () => {
    const parts = stretches({ ...lane, hops: [[20, 60]] });
    expect(parts.map((s) => [s.from, s.to])).toStrictEqual([
      [0, 20],
      [60, 200],
    ]);
  });
});
