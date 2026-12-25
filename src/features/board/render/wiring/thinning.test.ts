import { describe, expect, it } from 'vitest';
import { ALWAYS, bundleGaps } from './thinning';
import { mkLane } from './routes';

const at = (y: number) =>
  mkLane([
    [0, y],
    [1000, y],
  ]);

describe('how a bundle thins out from far', () => {
  it('keeps every second lane at twice the pitch, every fourth at four times', () => {
    expect(bundleGaps([0, 20, 40, 60, 80].map((y) => at(y)))).toStrictEqual([ALWAYS, 20, 40, 20, 80]);
  });
  it('starts again at the next bundle', () => {
    expect(bundleGaps([0, 20, 900, 920].map((y) => at(y)))).toStrictEqual([ALWAYS, 20, ALWAYS, 20]);
  });
  it('leaves a lone lane lit', () => {
    expect(bundleGaps([at(0)])).toStrictEqual([ALWAYS]);
  });
});
