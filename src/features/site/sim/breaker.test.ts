import { describe, expect, it } from 'vitest';
import { newBreaker, stepBreaker, ticksToLatch, ticksToTrip } from './breaker';

/** Ticks until it lets go, from this warmth, or Infinity after three hours. */
function tripAfter(load: number, heat = 0): number {
  const b = { ...newBreaker(), heat };
  for (let t = 1; t <= 3 * 3600; t++) {
    if (stepBreaker(b, load)) {
      return t;
    }
  }
  return Infinity;
}

describe('a thermal-magnetic breaker', () => {
  it('holds its rating for ever, and lets go within an hour at 135 %', () => {
    expect(tripAfter(1)).toBe(Infinity);
    expect(tripAfter(1.35)).toBeLessThan(3600);
  });

  it('takes minutes at 130 %, seconds at 200 %, and no time in a short circuit', () => {
    expect(tripAfter(1.3)).toBeGreaterThan(120);
    expect(tripAfter(1.3)).toBeLessThan(300);
    expect(tripAfter(2)).toBeGreaterThan(10);
    expect(tripAfter(2)).toBeLessThan(60);
    expect(tripAfter(10)).toBe(1);
  });

  it('is faster when its wire is warm already', () => {
    expect(tripAfter(1.3, 0.64)).toBeLessThan(tripAfter(1.3));
  });

  it('says in how many ticks it lets go, and when it holds', () => {
    expect(ticksToTrip(newBreaker(), 1.3)).toBe(tripAfter(1.3));
    expect(ticksToTrip(newBreaker(), 1)).toBeNull();
  });

  it('must cool before its switch holds again', () => {
    const b = newBreaker();
    while (!stepBreaker(b, 1.5)) {
      // It warms.
    }
    const wait = ticksToLatch(b);
    expect(wait).toBeGreaterThan(5);
    for (let t = 0; t < wait; t++) {
      stepBreaker(b, 0);
    }
    expect(ticksToLatch(b)).toBe(0);
  });
});
