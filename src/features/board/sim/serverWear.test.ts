import { describe, expect, it } from 'vitest';
import type { InstalledDevice } from './board';
import { fanShare, nextWorn, placeName, signOf, wearClock } from './serverWear';

const part = (spec: string, slot: string): InstalledDevice => ({ id: slot, spec, slot });
const PARTS = [
  part('fan80s', 'fan-bay0'),
  part('fan80s', 'fan-bay1'),
  part('psus1', 'psu-bay0'),
  part('ram3', 'dimm0'),
  ...Array.from({ length: 16 }, (_, k) => part('ssd1', `drive-bay${k}`)),
];

/** The first `n` events of a server: the wait before each, and its part. */
function events(seed: number, n: number, parts = PARTS): { wait: number; slot: string }[] {
  let clock = wearClock(seed);
  return Array.from({ length: n }, () => {
    const wait = clock.left,
      next = nextWorn(clock, parts);
    ({ clock } = next);
    return { wait, slot: next.part?.slot ?? '' };
  });
}

describe('when a part of a server starts to wear out', () => {
  const list = events(7, 800),
    count = (type: string): number => list.filter((e) => e.slot.startsWith(type)).length;

  it('about one in 8 hours of game time, never in the first 4', () => {
    const waits = list.map((e) => e.wait);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(4 * 3600);
    expect(Math.max(...waits)).toBeLessThanOrEqual(12 * 3600);
    expect(waits.reduce((a, b) => a + b, 0) / waits.length / 3600).toBeCloseTo(8, 0);
  });

  it('is the same for the same seed, another one for another', () => {
    expect(events(7, 20)).toStrictEqual(list.slice(0, 20));
    expect(events(8, 20)).not.toStrictEqual(list.slice(0, 20));
  });

  it('sixteen drives do not make the drives fail more than their share', () => {
    expect(count('drive-bay') / list.length).toBeCloseTo(3 / 8, 1);
    expect(count('fan-bay') / list.length).toBeCloseTo(2 / 8, 1);
    expect(count('psu-bay') / list.length).toBeCloseTo(2 / 8, 1);
    expect(count('dimm') / list.length).toBeCloseTo(1 / 8, 1);
  });

  it('a drive that lasts four times as long fails a quarter as often', () => {
    const long = [...PARTS.slice(0, 4), ...Array.from({ length: 16 }, (_, k) => part('ssds2k', `drive-bay${k}`))],
      hits = events(7, 1600, long).filter((e) => e.slot.startsWith('drive-bay')).length;
    expect(hits / 1600).toBeCloseTo(3 / 8 / 4, 1);
    expect(hits / 1600).toBeGreaterThan(0.05);
  });

  it('with no part that can fail nothing happens, and the clock goes on', () => {
    const next = nextWorn(wearClock(7), []);
    expect(next.part).toBeUndefined();
    expect(next.clock.left).toBeGreaterThan(0);
  });
});

describe('what a part says', () => {
  it('has a sign that grows, and none on a good part', () => {
    const at = (spec: string, worn: number): string | null => signOf({ ...part(spec, 'x0'), worn });
    expect(signOf(part('fan80s', 'fan-bay0'))).toBeNull();
    expect(at('fan80s', 0.5)).toContain('25%');
    expect(at('psus1', 1)).toContain('120 mV of the 120 mV');
    expect(at('ram3', 0.5)).toContain('30 errors');
    expect(at('ssd1', 0.5)).toContain('bad cells');
    expect([fanShare({}), fanShare({ worn: 1 })]).toStrictEqual([1, 0.5]);
  });

  it('names the place', () => {
    expect(['fan-bay2', 'psu-bay0', 'drive-bay15', 'dimm3'].map((s) => placeName(s))).toStrictEqual([
      'fan bay 3',
      'supply bay 1',
      'drive bay 16',
      'memory slot 4',
    ]);
  });
});
