// The game's WebGL renderer: three's own, with the lights in uniform buffers (`lightblocks.ts`) and a short way to draw what did not change
// (`fastdraw.ts`). Make every renderer here: the light chunks are patched for all of them, so one without the buffers draws with no light
// (`litrenderer.test.ts` looks for others).
import { WebGLRenderer } from 'three';
import type * as threeTypes from 'three';
import { FastDraw } from './fastdraw';
import { blockBuffers } from './lightblocks';
import { slimShadows } from './shadowslim';
import { onPrograms } from './threeparts';

/** A renderer whose cuts also hold after its context is lost and comes back. */
export function litRenderer(parameters: threeTypes.WebGLRendererParameters): WebGLRenderer {
  const renderer = new WebGLRenderer(parameters),
    draws = new FastDraw(renderer);
  // (three reads the logs of every program at its first use, and the page waits for the driver each time: dev only)
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  const start = (): void => {
    const blocks = blockBuffers(renderer);
    onPrograms(renderer, (program, uniforms) => {
      blocks(program, uniforms);
      draws.heard(program, uniforms);
    });
  };
  start();
  slimShadows(renderer);
  // (three's own listener came first: its lists are new ones by now)
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    draws.reset();
    start();
  });
  return renderer;
}
