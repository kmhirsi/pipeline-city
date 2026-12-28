// What the 3D world follows (board3d.ts): the snapshot (the world is built again from it), the page's size, and a lost GL context come back.
import { effect } from '@preact/signals';
import { worldHooks } from '@/app/firstSnapshot';
import { snapshot, starting } from '@/app/store';
import { refillMaps } from '@/core/render/three/lightmapmix';
import { dropFar } from './far';
import { dropGame, prepareGame } from './gameload';
import { rebuild } from './rebuild';
import { asideRev } from './serverview';
import { followSite } from './site';
import type { Core } from './world';

/** The room's light after a lost context: its baked maps are read again, then summed, and the probes see the room in that light. */
async function relight({ held, stage }: Core): Promise<void> {
  await refillMaps();
  held.bounces = 3;
  held.probed = false;
  held.room?.redrawAll();
  stage.demand.ask();
}

/**
 * A lost context is back: every program is gone, so nothing waits for the old ones. A new board or case on its way shows at once, and the frame
 * links the picture's programs again (`warmStep`). Every picture the GPU drew for itself is gone too: the room's light is captured again as for a
 * new room (it stayed dark until the hour changed it).
 */
function restored(c: Core): void {
  const { held, stage } = c;
  held.linking = null;
  held.kit = null;
  held.later = null;
  held.priming = null;
  dropFar(held);
  held.warmed = false;
  held.moves.wait = null;
  if (held.next) {
    held.next.programs = [];
  }
  stage.shadows.reset();
  rebuild(c);
  stage.demand.ask();
  void relight(c);
}

/** Snapshot, size and context: each asks for a new picture. */
export function followPage(c: Core): void {
  const { stage } = c;
  worldHooks.prepare = async (s, inView): Promise<void> => prepareGame(c, s, inView);
  worldHooks.drop = (): void => {
    dropGame(c);
    stage.demand.ask();
  };
  effect(() => {
    void snapshot.value;
    void asideRev.value;
    void starting.value; // (a game that comes keeps the world as it is; one that does not start brings the title back)
    rebuild(c);
    followSite(c);
  });
  new ResizeObserver(() => {
    stage.W = stage.host.clientWidth;
    stage.H = Math.max(1, stage.host.clientHeight);
    stage.renderer.setSize(stage.W, stage.H);
    stage.post.setSize(stage.W, stage.H);
    stage.demand.ask(); // (a new size clears the canvas)
  }).observe(stage.host);
  stage.canvas.addEventListener('webglcontextrestored', () => {
    restored(c);
  });
}
