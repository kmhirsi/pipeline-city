import { describe, expect, it } from 'vitest';
import { ModCache, ModEvent } from './modcache';

const cache = () => new ModCache({ lines: 8, ways: 2, penalty: 2 });

describe('the cache module', () => {
  it('misses once, then hits every word of the line', () => {
    const c = cache();
    expect(c.load(0x1_00)).toStrictEqual({ hit: false, whole: false });
    for (const word of [0, 4, 8, 12]) {
      expect(c.load(0x1_00 + word)).toStrictEqual({ hit: true, whole: true });
    }
    expect(c.stats).toStrictEqual({ hits: 4, misses: 1, writes: 0 });
  });

  it('keeps a word the CPU wrote, without the rest of its line', () => {
    const c = cache();
    c.write(0x1_04, 4);
    expect(c.load(0x1_04)).toStrictEqual({ hit: true, whole: false });
    expect(c.load(0x1_00)).toStrictEqual({ hit: true, whole: true });
    const d = cache();
    d.write(0x1_04, 4);
    expect(d.load(0x1_00).hit).toBe(false);
  });

  it('keeps the whole line when the CPU fills 16 bytes at once', () => {
    const c = cache();
    c.write(0x1_00, 16);
    expect(c.load(0x1_0c)).toStrictEqual({ hit: true, whole: true });
  });

  it('a byte written to a line it does not hold changes nothing', () => {
    const c = cache();
    c.write(0x1_04, 1);
    expect(c.filled()).toBe(0);
  });

  it('throws out the line of the set used longest ago', () => {
    const c = cache(); // 4 sets: lines 64 bytes apart share one
    c.load(0);
    c.load(64);
    c.load(0);
    c.load(128);
    expect(c.view().recent.at(-1)).toMatchObject({ kind: ModEvent.Miss, evicted: 4 });
    expect(c.load(0).hit).toBe(true);
    expect(c.load(64).hit).toBe(false);
  });

  it('is empty again after a reset, and counts its accesses for the power model', () => {
    const c = cache();
    c.load(0);
    c.write(4, 4);
    expect(c.takeBusy()).toBe(2);
    expect(c.takeBusy()).toBe(0);
    c.invalidate();
    expect(c.filled()).toBe(0);
    expect(c.load(0).hit).toBe(false);
  });

  it('refuses a shape that is not a power of two', () => {
    expect(() => new ModCache({ lines: 6, ways: 2, penalty: 2 })).toThrow('powers of two');
  });
});
