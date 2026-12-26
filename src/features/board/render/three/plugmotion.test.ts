import { describe, expect, it } from 'vitest';
import { CLICK_S, fallClock, insertOffset, reseatOffset } from './plugmotion';

/** `f` at 101 even points from 0 to `to`. */
const sampled = (f: (x: number) => number, to: number): number[] =>
  Array.from({ length: 101 }, (_, i) => f((to * i) / 100));
/** The steps from each value to the next. */
const steps = (y: readonly number[]): number[] => y.slice(1).map((v, i) => v - (y[i] ?? 0));
/** How far past home (units) the click pushes a plug `engage` long. */
const past = (engage: number): number =>
  -engage * Math.min(...sampled((t) => insertOffset(0.18 + t, 0.18, engage), CLICK_S));

describe('the clock of a fall', () => {
  it.each([
    ['the player lets go', false, 1.1],
    ['a script lets go', true, 0.8],
  ])('slows to a stop when %s, and never goes back', (_name, auto, over) => {
    const s = steps(sampled((t) => fallClock(t, auto).at, over));
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...s)).toBeLessThan((over / 100) * 1.001);
    // (its last hundredth runs at less than a hundredth of the pace: no cut)
    expect(s.at(-1)).toBeLessThan(over / 10_000);
    expect(fallClock(over + 0.001, auto).over).toBe(true);
    expect(fallClock(over - 0.01, auto).over).toBe(false);
  });
});

describe('a plug that goes home', () => {
  it('starts and stops slowly when it is let go half out', () => {
    const y = sampled((u) => reseatOffset(0.5, u), 1),
      s = steps(y).map((v) => Math.abs(v));
    expect(y[0]).toBe(0.5);
    expect(y.at(-1)).toBe(0);
    expect(s[0]).toBeLessThan(0.001);
    expect(s.at(-1)).toBeLessThan(0.001);
  });

  it('clicks at most 8 units past home, however long the plug is', () => {
    expect(past(60)).toBeCloseTo(3.6);
    expect(past(900)).toBeCloseTo(8);
  });
});
