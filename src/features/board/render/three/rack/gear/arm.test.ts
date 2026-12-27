// The sums behind the leads of a rack (docs/render/rack.md "The gear"): the cable arm keeps its length, the lanes do not cross, a way keeps its corners.
import { describe, expect, it } from 'vitest';
import { CHASSIS } from '../plan';
import { ARM, armLinks, armPath, armPoint } from './arm';
import { toCount } from './loom';
import { lanesOf } from './patchleads';

type P = [number, number, number];
const far = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((v, i) => v - (b[i] ?? Number.NaN)));

describe('the cable arm', () => {
  it.each([CHASSIS.short, CHASSIS.deep])('keeps the length of its links on the way out', (c) => {
    for (const u of [0, 0.3, 0.7, 1]) {
      const { inner, outer, length } = armLinks(u, c);
      expect(far(inner.from, inner.to)).toBeCloseTo(length);
      expect(far(outer.from, outer.to)).toBeCloseTo(length);
      expect(armPoint(u, 0, c)).toStrictEqual([ARM.x, ARM.y, u * c.pull + ARM.inner]);
      expect(armPoint(u, 1, c)[2]).toBeCloseTo(ARM.outer);
      expect(armPath(u, ARM.y, c).every((p) => p.every((v) => Number.isFinite(v)))).toBe(true);
    }
  });
});

describe('the sums of the leads', () => {
  it('puts leads that would cross in lanes of their own', () => {
    expect(
      lanesOf([
        { from: 0, to: 50 },
        { from: 20, to: 70 },
        { from: 200, to: 220 },
      ]),
    ).toStrictEqual([1, 0, 0]);
    expect(
      lanesOf([
        { from: 50, to: 0 },
        { from: 70, to: 20 },
      ]),
    ).toStrictEqual([0, 1]);
  });

  it('brings a way to a number of points and keeps its ends and its corners', () => {
    const way: P[] = [
        [0, 0, 0],
        [100, 0, 0],
        [100, 10, 0],
      ],
      more = toCount(way, 9);
    expect(more).toHaveLength(9);
    expect(more[0]).toStrictEqual([0, 0, 0]);
    expect(more.at(-1)).toStrictEqual([100, 10, 0]);
    expect(more).toContainEqual([100, 0, 0]);
    expect(toCount(more, 3)).toStrictEqual(way);
  });
});
