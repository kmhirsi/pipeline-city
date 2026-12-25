import { describe, expect, it } from 'vitest';
import { KEY1, keyShare, letterPose } from './mailpath';

describe('letterPose', () => {
  it('comes in from the upper west, rests closed, then opens and fades out', () => {
    const start = letterPose(0),
      rest = letterPose(0.3),
      gone = letterPose(1);
    expect(start.x).toBeLessThan(-1000);
    expect(start.y).toBeGreaterThan(1000);
    expect(start.alpha).toBe(0);
    expect(rest.alpha).toBe(1);
    expect(rest.flap).toBe(1);
    expect(letterPose(0.5).flap).toBe(-1);
    expect(gone.alpha).toBe(0);
  });
});

describe('keyShare', () => {
  it('waits in the letter, then goes all the way without a stop', () => {
    expect(keyShare(0.1)).toBeNull();
    expect(keyShare(KEY1)).toBe(1);
    expect(keyShare(1)).toBe(1);
    const us = Array.from({ length: 20 }, (_, i) => 0.55 + i * 0.012),
      steps = us.map((u) => Number(keyShare(u + 0.012)) - Number(keyShare(u)));
    expect(Math.min(...steps)).toBeGreaterThan(0.01);
  });
});
