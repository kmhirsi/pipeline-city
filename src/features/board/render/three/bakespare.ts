// What the art baker (bake.ts) keeps of a drawing between two bakes. Pixi cuts each big Graphics into triangles, packs them into a buffer and
// sends that to the GPU, then keeps the triangles and the packed copy: some 400 MB with eleven machines, for a next bake that reads neither.
// A while after the last bake the copies go; the GPU's own stay, so the next bake is as quick as before. A lost context has to cut the
// triangles again (`redraw`). Read against `GraphicsContextSystem`, `Batcher` and `GlBufferSystem` of Pixi 8.22.
import * as pixi from 'pixi.js';

/** How long the bakes must rest before the copies go (ms). */
const REST_MS = 2000;

/** Has the GPU this buffer as it is now? */
function onGpu(b: pixi.Buffer, uid: number): boolean {
  const gl = b._gpuData[uid];
  return gl !== undefined && 'updateID' in gl && gl.updateID === b._updateID;
}

/** Empties `b`, whose data the GPU has: Pixi takes the empty one as sent, and does not free the GPU's before the drawing goes. */
function empty(b: pixi.Buffer, uid: number): void {
  const gl = b._gpuData[uid];
  if (gl === undefined || !('updateID' in gl)) {
    return;
  }
  // (of the same kind: a draw asks the index buffer for its bytes an index)
  b.data = b.data.slice(0, 0);
  gl.updateID = b._updateID;
  b.autoGarbageCollect = false;
}

/** Drops the copies of one Graphics' triangles, if it draws with a buffer of its own that the GPU has. */
function slim({ context }: pixi.Graphics, uid: number): void {
  const gpu = context._gpuData[uid],
    batcher = gpu?.graphicsData?.batcher;
  if (!gpu || !batcher) {
    return;
  }
  // (the vertices and the indices)
  const { buffers } = batcher.geometry;
  if (!buffers.every((b) => b.data.length > 0 && onGpu(b, uid))) {
    return;
  }
  for (const b of buffers) {
    empty(b, uid);
  }
  batcher.attributeBuffer = new pixi.ViewableBuffer(0);
  batcher.indexBuffer = new Uint16Array(0);
  const { vertices, uvs, indices } = gpu.geometryData;
  vertices.length = 0;
  uvs.length = 0;
  indices.length = 0;
}

/** Drops the copies of every drawing under `art` that `r` has on the GPU. */
export function slimArt(art: pixi.Container, r: pixi.Renderer): void {
  if (art instanceof pixi.Graphics) {
    slim(art, r.uid);
  }
  for (const c of art.children) {
    slimArt(c, r);
  }
}

/** Every drawing is cut into triangles again at its next bake: `r` lost what the GPU had. */
export function redraw(r: pixi.Renderer): void {
  const { gc } = r,
    was = gc.maxUnusedTime;
  gc.maxUnusedTime = -1;
  gc.run();
  gc.maxUnusedTime = was;
}

/** Runs `rest` with what was baked once no bake has come for a while. Returns the call to make at each bake. */
export function whenRested(rest: (baked: Iterable<pixi.Container>) => void): (art: pixi.Container) => void {
  const baked = new Set<pixi.Container>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (art) => {
    baked.add(art);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const all = [...baked].filter((a) => !a.destroyed);
      baked.clear();
      rest(all);
    }, REST_MS);
  };
}
