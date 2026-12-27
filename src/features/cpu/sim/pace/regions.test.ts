import { describe, expect, it } from 'vitest';
import { regionOf, Regions } from './regions';

describe('the parts of a program', () => {
  it('counts 64 bytes of code as one part', () => {
    expect(regionOf(64 * 16)).toBe(regionOf(64 * 16 + 60));
    expect(regionOf(64 * 17)).toBe(regionOf(64 * 16) + 1);
  });

  it('has the pace of the program until it has seen enough of a part', () => {
    const r = new Regions();
    r.add(3, { cycles: 300, instructions: 30 }, 2);
    expect(r.factor(3)).toBe(1);
    r.add(3, { cycles: 700, instructions: 70 }, 2);
    expect(r.factor(3)).toBe(5);
    expect(r.factor(4)).toBe(1);
  });

  it('does not blame a part for a slow place', () => {
    const r = new Regions();
    r.add(3, { cycles: 200, instructions: 100 }, 2);
    r.add(3, { cycles: 400, instructions: 100 }, 4); // the other cores were busy: the whole program was slower
    expect(r.factor(3)).toBe(1);
  });
});
