import { describe, expect, it } from 'vitest';
import { halve } from './halve';
import { decode, encode } from './rgbm';

describe('halve', () => {
  it('takes the mean light of the four texels, of those that are read', () => {
    const rgb = new Float32Array([1, 0.5, 0, 0, 0, 0, 0.5, 0.25, 0, 0.5, 0.25, 0]),
      whole = encode({ width: 2, height: 2, rgb, scale: 1 });
    const light = (keep: number[]) => {
      const { bytes, ...size } = halve(whole, { width: 2, height: 2 }, new Uint8Array(keep));
      expect(size).toStrictEqual({ width: 1, height: 1 });
      return [...decode(bytes, { ...size, scale: 1 })];
    };
    expect(light([1, 1, 1, 1])[0]).toBeCloseTo(0.5, 1);
    // (rows from the top: the bottom row holds the bright texel and the black one)
    expect(light([0, 0, 1, 0])[0]).toBeCloseTo(1, 1);
    expect(light([0, 0, 0, 0])).toStrictEqual([0, 0, 0]);
  });
});
