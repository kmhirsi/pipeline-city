// The game's WebGL renderer: three's own, with the lights in uniform buffers (`lightblocks.ts`). Make every renderer here: the light chunks are
// patched for all of them, so one without the buffers draws with no light (`litrenderer.test.ts` looks for others).
import { WebGLRenderer } from 'three';
import type * as threeTypes from 'three';
import { blockBuffers } from './lightblocks';
import { onPrograms } from './threeparts';

/** A renderer whose cuts also hold after its context is lost and comes back. */
export function litRenderer(parameters: threeTypes.WebGLRendererParameters): WebGLRenderer {
  const renderer = new WebGLRenderer(parameters);
  const start = (): void => {
    onPrograms(renderer, blockBuffers(renderer));
  };
  start();
  // (three's own listener came first: its lists are new ones by now)
  renderer.domElement.addEventListener('webglcontextrestored', start);
  return renderer;
}
