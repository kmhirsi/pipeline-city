// A lightmap's bytes (RGBA8: RGBM, `rgbm.ts`) as a lossless WebP: the same bytes as the PNG in three quarters of its size, for the texture levels
// that take the exact maps (`EXACT_MAPS`, `room3d/bake.ts`). For `bake.mjs` and `lightmaps.mjs`. About 20 s a map.
import { createRequire } from 'node:module';

/**
 * @typedef {{ width: number; height: number; channels: 4 }} Raw
 * @typedef {{ webp(o: { lossless: true; exact: true; effort: number; quality: number }): Pipe; raw(): Pipe; toBuffer(): Promise<Buffer> }} Pipe
 */
// (the image library of the KTX2 encoder, not a dependency of its own)
/** @type {(file: Buffer | Uint8Array, o?: { raw: Raw }) => Pipe} */
// oxlint-disable-next-line typescript/no-unsafe-assignment -- `require` gives any; the type above is the part of the library used here
const sharp = createRequire(import.meta.resolve('ktx2-encoder'))('sharp');

/**
 * The WebP file of `rgba` (width x height, 8 bits a channel, not premultiplied). Throws when it does not hold the same bytes.
 * @param {Uint8Array} rgba
 * @param {{ width: number; height: number }} size
 */
export async function webpOf(rgba, { width, height }) {
  // (`exact`: the colour of a texel with no alpha stays too)
  const file = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, exact: true, effort: 6, quality: 100 })
    .toBuffer();
  const back = await sharp(file).raw().toBuffer();
  if (!back.equals(rgba)) {
    throw new Error('the WebP does not hold the bytes of the map');
  }
  return file;
}
