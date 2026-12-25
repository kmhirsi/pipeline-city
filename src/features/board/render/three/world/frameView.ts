// The frame's view (board3d.ts): the title's sway or the game's start, the eye eased toward its goal and kept in the room, and the flights that
// arrive. What holds the view still or fits it again: `frameFit.ts`.
import { hover } from '@/app/hover';
import type { Snapshot } from '@/worker/protocol';
import { applyView, settled, stepView } from '@/core/render/three/camera';
import { keepWhole } from '@/core/render/three/sight';
import { eyeRoom } from '@/features/room/render/three/roomplan';
import { flyToRoom } from './flights';
import { holdStep, remeasure } from './frameFit';
import { aspect, inRoom, keeping, menuView } from './view';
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
    s.stage.canvas.style.pointerEvents = cam.menu ? 'none' : '';
  }
  if (cam.menu && hover.peek()) {
    hover.value = null;
  }
};

/**
 * The eye eases toward its goal; a flight that has arrived says so. On its way to the overview (from the title, from close, or to fit the HUD's new inset)
 * the target may pass the height of the desk's top: the view goes past it and does not shrink in the desk's shadow (`keepWhole`).
 */
const ease = (s: Scope, dt: number): void => {
  const { cam } = s;
  const { goal, atOverview } = cam;
  let { view } = cam;
  const eased = stepView(view, goal, dt);
  view =
    atOverview && !(import.meta.env.DEV && cam.unclamped)
      ? keepWhole(eased, eyeRoom(), keeping(s, false, goal.y))
      : inRoom(s, eased, false);
  cam.view = view;
  if (cam.flying && settled(view, goal)) {
    cam.flying = false;
  }
  if (cam.pending && settled(view, goal)) {
    const p = cam.pending;
    cam.pending = null;
    p(true);
  }
};

/** The frame's view. (The camera goes where the player and the flights put it, nothing else: no part turns it.) */
export function viewStep(w: World, snap: Snapshot | null, p: { now: number; dt: number }): void {
  menuStep(w, snap, p.now);
  holdStep(w);
  ease(w, p.dt);
  applyView(w.stage.camera, w.cam.view, aspect(w));
  remeasure(w);
}
