// The light map files of the room as textures: the bytes that they hold, and nothing kept in memory once the GPU has them.

import { NearestFilter, NoColorSpace, Texture } from 'three';
import { shareTex } from './geometry';

/** The file at `url`; throws when the server does not give it. */
export async function fetchFile(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error(`${url}: ${r.status}`);
  }
  return r;
}

/** The maps whose pixels are on the GPU alone, each with its file: a lost context takes the pixels with it (`refillMaps`). */
const sent = new Map<Texture, Blob>();

const pixelsOf = async (file: Blob): Promise<ImageBitmap> =>
  createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

/** The GPU lost its textures: the maps it had are read from their files again. */
export async function refillMaps(): Promise<void> {
  const lost = [...sent];
  sent.clear();
  await Promise.all(
    lost.map(async ([t, file]) => {
      t.image = await pixelsOf(file);
      t.needsUpdate = true;
    }),
  );
}

/** A lightmap file as the bytes it holds: the alpha is not a coverage and the values are not colours. Its pixels leave the memory once on the GPU. */
export async function dataTexture(url: string): Promise<Texture> {
  const r = await fetchFile(url),
    blob = await r.blob();
  const t = new Texture<ImageBitmap | null>(await pixelsOf(blob));
  t.onUpdate = () => {
    t.image?.close();
    t.image = null;
    sent.set(t, blob);
  };
  t.flipY = false;
  t.generateMipmaps = false;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.colorSpace = NoColorSpace;
  t.needsUpdate = true;
  return shareTex(t);
}
