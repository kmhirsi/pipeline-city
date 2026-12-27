/* oxlint-disable import/max-dependencies -- the view's step calls each of its parts, each in its own module */
// The frame's view (board3d.ts): the title's sway or the game's start, the walk, and the eye on its way to its goal (`frameEase.ts`). What holds
// the view still or fits it again: `frameFit.ts`.
import { hover } from '@/app/hover';
import type { Snapshot } from '@/worker/protocol';
import { applyView } from '@/core/render/three/camera';
import { flyToRoom } from './flights';
import { ease } from './frameEase';
import { holdStep, remeasure } from './frameFit';
import { refocus } from './moves';
import { roundStep } from './rackview';
import { followServer } from './serverflight';
import { aspect, menuView } from './view';
import { walkStep } from './walk';
import type { Scope, World } from './world';

/** The title shows (no game yet): the view turns over the room; the game's start flies it to the overview. */
const menuStep = (s: Scope, snap: Snapshot | null, now: number): void => {
  const { cam } = s;
  if (!snap) {
    cam.goal = menuView(s, now / 1000);
  } else if (cam.menu) {
    flyToRoom(s);
  }
  if (cam.menu !== !snap) {
    cam.menu = !snap;
    cam.hand = 0;
    s.stage.canvas.style.pointerEvents = cam.menu ? 'none' : '';
  }
  if (cam.menu && hover.peek()) {
    hover.value = null;
  }
};

/** The frame's view. (The camera goes where the player and the flights put it, nothing else: no part turns it.) */
export function viewStep(w: World, snap: Snapshot | null, p: { now: number; dt: number }): void {
  menuStep(w, snap, p.now);
  holdStep(w);
  walkStep(w, p.dt);
  followServer(w);
  roundStep(w, p.dt);
  ease(w, p.dt);
  refocus(w);
  applyView(w.stage.camera, w.cam.view, aspect(w));
  remeasure(w);
}
