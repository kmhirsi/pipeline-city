import { describe, expect, it } from 'vitest';
import { openAt } from './boxshade';
import type * as boxshadeTypes from './boxshade';

const plate: boxshadeTypes.ShadeBox = { x: [-1, 1], y: [1, 2], z: [-1, 1], k: 1 },
  UP = [0, 1, 0] as const;

describe('the light a box takes away', () => {
  it('is the known form factor of a square plate over a point', () => {
    // (a plate of 2 x 2 at a height of 1, from the textbook formula)
    expect(openAt([0, 0, 0], UP, [plate])).toBeCloseTo(1 - 0.5541, 3);
    expect(openAt([0, 0, 0], UP, [{ ...plate, k: 0.5 }])).toBeCloseTo(1 - 0.5541 / 2, 3);
  });

  it('is all of it under a box that stands there, half of it at the foot of a long high wall, and none far away', () => {
    expect(openAt([0, 0, 0], UP, [{ ...plate, y: [0, 2] }])).toBe(0);
    expect(openAt([1.001, 0, 0], UP, [{ x: [-1, 1], y: [0, 900], z: [-900, 900], k: 1 }])).toBeCloseTo(0.5, 2);
    expect(openAt([300, 0, 0], UP, [plate])).toBeGreaterThan(0.999);
  });

  it('counts only what is in front of the surface', () => {
    const behind = { ...plate, y: [-3, -2] } as const,
      across = { ...plate, y: [-2, 2] } as const,
      half = { ...plate, y: [0, 2] } as const;
    expect(openAt([3, 0, 0], UP, [behind])).toBe(1);
    expect(openAt([3, 0, 0], UP, [across])).toBeCloseTo(openAt([3, 0, 0], UP, [half]), 6);
  });

  it('lets two things each take their share of what is left', () => {
    const one = openAt([2, 0, 0], UP, [plate]);
    expect(openAt([2, 0, 0], UP, [plate, plate])).toBeCloseTo(one * one, 6);
  });
});
