import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { dev, snap } from '@/core/ui/testdata';
import type { HelperView } from '@/features/helper/sim/view';
import { itemsOf } from '@/features/board/ui/perf/perfItems';
import type { Snapshot } from '@/worker/game/game';
import { BottleneckWatch } from './bottleneck';
import { PerfMeter } from './meter';

const CPU = dev({ id: 'cpu', spec: 'cpu2' });
const CACHE = dev({ id: 'mod', spec: 'cache1', kind: 'helper', name: 'Cache module 32K', slot: 'helper0' });
const MATHS = dev({ id: 'mod', spec: 'fpu1', kind: 'helper', name: 'Maths coprocessor', slot: 'helper0' });

/** The cache module after `n` seconds: three of four reads found, a quarter of its lines in use. */
const cache = (n: number): HelperView => ({
  kind: 'cache',
  lines: 2048,
  ways: 2,
  sets: 1024,
  filled: 512,
  map: [],
  stats: { hits: n * 30, misses: n * 10, writes: 0 },
  recent: [],
});

/** The maths chip after `n` seconds: two divisions and one addition each second, and the processor waits for most of that. */
const maths = (n: number): HelperView => ({
  kind: 'fpu',
  stack: [],
  op: null,
  left: 0,
  span: 0,
  a: 0,
  b: 0,
  result: 0,
  error: false,
  ops: { add: n, sub: 0, mul: 0, div: n * 2 },
  waits: n * 60,
  log: [],
  cycles: { add: 6, mul: 8, div: 24 },
});

const at = (n: number, o: Partial<Snapshot>): Snapshot =>
  snap({ powered: true, phase: 'running', baseTick: n, cycle: n * 100, ...o });

const withCache = (n: number): Snapshot => at(n, { devices: [CPU, CACHE], helper: cache(n) });
const withMaths = (n: number): Snapshot => at(n, { devices: [CPU, MATHS], helper: maths(n) });
const off = (device: Snapshot['devices'][number]): Snapshot => snap({ powered: false, devices: [CPU, device] });

/** What the overlay says of the module after a new meter took the snapshots. */
function said(...snaps: Snapshot[]) {
  const m = new PerfMeter();
  const readings = snaps.map((s) => m.feed(s)).at(-1) ?? [];
  const { name, state, num, unit, caption, rows } = must(
    itemsOf(readings, null).find((i) => i.kind === 'helper'),
    'item',
  );
  return { name, state, num, unit, caption, rows: rows.map((r) => `${r.label}: ${r.text}`) };
}

describe('the module beside the processor', () => {
  it('says how often the cache module had what the processor needed', () => {
    expect(said(withCache(0), withCache(1), withCache(2))).toStrictEqual({
      name: 'Cache module',
      state: 'active',
      num: '75%',
      unit: 'found',
      caption: 'It had 75% of what the CPU needed: no wait for the RAM',
      rows: ['Reads the CPU sent it: 40/s', 'Space used: 25%'],
    });
  });

  it('says how many sums the maths chip did, and how long it worked', () => {
    expect(said(withMaths(0), withMaths(1), withMaths(2))).toStrictEqual({
      name: 'Maths chip',
      state: 'active',
      num: '3.0',
      unit: 'sums/s',
      caption: 'It works 54% of the time',
      rows: ['The CPU waits for it: 60%'],
    });
  });

  it('names the maths chip as what slows the PC while the processor waits for it', () => {
    const m = new PerfMeter(),
      watch = new BottleneckWatch();
    const seen = Array.from({ length: 40 }, (_, n) => {
      const s = withMaths(n);
      return watch.update(m.feed(s), s);
    });
    expect(seen.at(-1)).toStrictEqual({
      id: 'mod',
      reason: 'The processor waits for the maths chip 60% of the time.',
    });
  });

  it('keeps its name while the PC is off', () => {
    expect([CACHE, MATHS].map((d) => said(off(d)).name)).toStrictEqual(['Cache module', 'Maths chip']);
  });
});
