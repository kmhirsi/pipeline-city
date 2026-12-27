// A lightmap at half its size, for the KTX2 of the dim groups (`ktx2.mjs`; src/features/room/light.md, "Size and budget").
import { putTexel } from './rgbm';
import type * as rgbmTypes from './rgbm';

/**
 * A map at half its size, for the groups whose light is dim and soft (`ktx2.mjs`): each texel is the mean light of its four, of those the
 * receivers read (`keep`, as in `encode`), so no black from between the charts comes in. The scale stays.
 */
export function halve(
  bytes: Uint8Array,
  { width, height }: rgbmTypes.Size,
  keep: Uint8Array,
): rgbmTypes.Size & { bytes: Uint8Array } {
  if (width % 2 !== 0 || height % 2 !== 0) {
    throw new Error(`a map of ${width} x ${height} has no half`);
  }
  const w = width / 2,
    h = height / 2,
    out = new Uint8Array(w * h * 4);
  for (let t = 0; t < w * h; t++) {
    const first = 2 * Math.floor(t / w) * width + 2 * (t % w),
      four = [first, first + 1, first + width, first + width + 1].filter((i) => keep[i] === 1);
    if (four.length === 0) {
      out[4 * t + 3] = 1;
      continue;
    }
    const byte = (i: number): number => (bytes[i] ?? 0) / 255,
      mean = (k: number): number =>
        four.reduce((sum, i) => sum + (byte(4 * i + k) * byte(4 * i + 3)) ** 2, 0) / four.length;
    putTexel(out, 4 * t, [mean(0), mean(1), mean(2)]);
  }
  return { width: w, height: h, bytes: out };
}
