// The scenes of `tools/flame.mjs`: the views at rest, the machine running, the eye on the move.
import { H, W } from './bench3d-config.mjs';
import { circle, stageOf, startRunning } from './bench3d-stage.mjs';

/** @typedef {{ pre: () => Promise<unknown>; run: (ms: number) => Promise<unknown> }} Scene `pre` is not recorded */

/** The scene of this name. @param {import('playwright-core').Page} page @param {string} name @returns {Scene} */
export function sceneOf(page, name) {
  const { go, wait, trace } = stageOf(page);
  /** @type {Record<string, Scene>} */
  const scenes = {
    room: { pre: async () => go('flyToRoom', 6000), run: wait },
    board: { pre: async () => go('flyToBoard', 6000), run: wait },
    cpu: { pre: async () => go('flyToCpu', 6000), run: wait },
    running: {
      pre: async () => {
        await page.evaluate(startRunning);
        await go('flyToBoard', 6000);
      },
      run: wait,
    },
    // (the right button turns the eye)
    orbit: {
      pre: async () => go('flyToBoard', 6000),
      run: async (ms) => {
        const middle = { x: W / 2, y: H / 2 };
        await page.mouse.move(middle.x + W / 12, middle.y);
        await page.mouse.down({ button: 'right' });
        await trace(ms, circle(middle, W / 12));
        await page.mouse.up({ button: 'right' });
      },
    },
  };
  const scene = scenes[name];
  if (!scene) {
    throw new Error(`no scene ${name}: ${Object.keys(scenes).join(', ')}`);
  }
  return scene;
}
