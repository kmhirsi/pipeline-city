// The 3D world runs (board3d.ts, docs/render/load.md): the frame, the light bake's wait and the shaders; the boot screen ends once the room's
// light has settled. Then, in the dev build, the tools' hook.
import { bootDone, bootStage } from '@/app/boot';
import { showTitle } from '@/app/firstSnapshot';
import { modelsIn } from '@/core/render/three/gltf';
import { devHook } from './devhook';
import { sendShapes } from './firstBuild';
import { frame } from './frame';
import type { World } from './world';

/** The frame on every animation frame, from the first after the light, the models and the saved game's racks are in; resolves when the loading picture goes. */
export async function runWorld(w: World): Promise<void> {
  const tick = (now: number): void => {
    frame(w, now);
    requestAnimationFrame(tick);
  };
  // the light bake's lightmap changes the room's programs: they link after it
  bootStage('Loading the light', 0.36);
  await w.held.room?.ready;
  // the saved game shows: its racks come into the room, and its other PCs are built while the first programs link
  showTitle();
  await w.held.racks.asked;
  // the models the room asked for (the mouse) are in before the programs start: one that joins after them links its own at the first draw
  await modelsIn();
  await sendShapes(w);
  bootStage('Preparing the shaders', 0.38);
  requestAnimationFrame(tick);
  await w.clock.shown;
  bootDone();
  devHook(w);
}
