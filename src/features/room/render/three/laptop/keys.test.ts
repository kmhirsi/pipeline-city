import { describe, expect, it } from 'vitest';
import { laptopKeys } from './keys';
import { BODY, WELL } from './plan';

describe('laptopKeys', () => {
  const keys = laptopKeys();

  it('keeps every key in the well, and the well on the deck', () => {
    for (const { x, z, w, d } of keys) {
      expect(Math.abs(x) + w / 2).toBeLessThan(WELL.w / 2);
      expect(Math.abs(z - WELL.z) + d / 2).toBeLessThan(WELL.d / 2);
    }
    expect(WELL.w).toBeLessThan(BODY.w);
  });

  it('leaves a gap between any two keys', () => {
    for (const [i, a] of keys.entries()) {
      for (const b of keys.slice(i + 1)) {
        const apart = Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.z - b.z) - (a.d + b.d) / 2);
        expect(apart, `${a.label} and ${b.label}`).toBeGreaterThan(0.6);
      }
    }
  });

  it('prints each letter once and every key but the space bar', () => {
    const letters = keys.map((k) => k.label).filter((l) => /^[A-Z]$/u.test(l));
    expect(letters.toSorted().join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(keys.filter((k) => k.label === '')).toHaveLength(1);
  });
});
