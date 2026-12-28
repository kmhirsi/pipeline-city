// A lightmap's bytes (RGBA8: RGBM, `rgbm.ts`) as a KTX2 file, for `bake.mjs` and `lightmaps.mjs` (`npm run bake:lm`). The Basis encoder is wasm
// (`ktx2-encoder`): no system tool. The file holds data, not a picture: linear, no mips, no flip (row 0 is the atlas's top, as the PNG's).
//   etc1s  (the default) 150 KB a map, a fifth of the PNG: the light is smooth, and a room shot differs from the PNG's by 0.2 of 255 (docs/render/load.md)
//   uastc  400 KB a map, a half of the PNG: the same shot differs by the same; for a light with hard edges, if a bake ever has one
// Near a dim surface by day both show their 4x4 blocks (the RGBM multiplier is a few levels there), so the game takes the PNGs at High
// (src/features/room/light.md, "What the game downloads").
// Both are one byte a texel on the GPU (BC7 or ASTC; ETC2 on a GPU with neither), a quarter of the PNG's.
import { encodeToKTX2 } from 'ktx2-encoder';
import { webpOf } from './webp.mjs';

/**
 * The groups whose KTX2 has half the size: the bounce of the four dimmest lamp groups, soft light with no edge in it. With all 13 at full size
 * the maps take 19.9 MB on the GPU at Low and Medium, over the cap of 16 (src/features/room/light.md, "Size and budget"). The PNG stays whole.
 */
const HALVED = new Set(['led', 'screen', 'sconce', 'picture']);

/** The options of each mode (`ktx2-encoder`'s names). */
const MODES = new Map([
  ['uastc', { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true }],
  ['etc1s', { isUASTC: false, qualityLevel: 255, compressionLevel: 3 }],
]);

/**
 * A group's files as the game loads them, from its map's bytes: the exact map as a WebP, and its KTX2 at half size if the group is one of `HALVED`. `keep`: the texels the
 * receivers read (`chartTexels`).
 * @param {string} id
 * @param {{ bytes: Uint8Array; width: number; height: number; mode?: string }} map
 * @param {{ keep: Uint8Array; halve: typeof import('./halve').halve }} how
 */
export async function gameMaps(id, { bytes, mode, ...size }, { keep, halve }) {
  // (an atlas with an odd side has no half: its maps stay whole, and the test of the files says if they are too large)
  const even = size.width % 2 === 0 && size.height % 2 === 0,
    map = even && HALVED.has(id) ? halve(bytes, size, keep) : { bytes, ...size };
  return {
    ktx2: await ktx2Of(map.bytes, { width: map.width, height: map.height, mode }),
    webp: await webpOf(bytes, size),
  };
}

/**
 * The KTX2 file of `rgba` (width x height, 8 bits a channel, not premultiplied), in `mode` (`etc1s`, the default, or `uastc`).
 * @param {Uint8Array} rgba
 * @param {{ width: number; height: number; mode?: string }} size
 */
async function ktx2Of(rgba, { width, height, mode = 'etc1s' }) {
  // (the encoder asks for the decoded image: it is the bytes as they are)
  const image = Promise.resolve({ width, height, data: rgba });
  const say = console.log;
  console.log = () => {
    // (the encoder prints each slice)
  };
  try {
    return await encodeToKTX2(new Uint8Array(4), {
      imageDecoder: async () => image,
      isKTX2File: true,
      generateMipmap: false,
      isYFlip: false,
      enableDebug: false,
      isPerceptual: false,
      isSetKTX2SRGBTransferFunc: false,
      ...MODES.get(mode),
    });
  } finally {
    console.log = say;
  }
}
