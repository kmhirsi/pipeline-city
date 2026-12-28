/* oxlint-disable import/max-dependencies -- the view's step calls each of its parts, each in its own module */
// The frame's view (board3d.ts): the menu's picture or the game's, the walk, and the eye on its way to its goal (`frameEase.ts`). What holds
// the view still or fits it again: `frameFit.ts`.
import { hover } from '@/app/hover';
import { arriving, played } from '@/app/store';
import { applyView } from '@/core/render/three/camera';
import { flyToRoom } from './flights';
import { finaleStep } from './finaleview';
import { ease } from './frameEase';
import { holdStep, remeasure } from './frameFit';
import { refocus } from './moves';
import { menuDoor, menuView, sweep, sweepAt } from './menuview';
import { roundStep } from './rackview';
import { buildAhead, followServer, opensLater, openThere } from './serverflight';
import { aspect } from './view';
import { walkStep } from './walk';
import type { World } from './world';

/** The menu's picture, or the game: the eye goes from one to the other in one move. */
const menuStep = (s: World): void => {
  const { cam } = s,
    menu = played.peek() === null || !s.held.snap || (s.cam.menu && opensLater(s));
  menuDoor(s, menu);
  if (menu) {
    cam.goal = menuView(s);
  }
  if (cam.menu !== menu) {
    if (!menu) {
      flyToRoom(s);
      openThere(s);
    }
    sweep(cam.view);
    cam.menu = menu;
    cam.hand = 0;
    s.stage.canvas.style.pointerEvents = cam.menu ? 'none' : '';
  }
  if (cam.menu && hover.peek()) {
    hover.value = null;
  }
};

/** The eye comes in from the menu. It is there when its move ends, or when the player takes it. */
const arrives = ({ cam }: World): void => {
  if (arriving.peek() && !cam.menu) {
    arriving.value = sweepAt();
  }
};

/** The frame's view. (The camera goes where the player and the flights put it, nothing else: no part turns it.) */
export function viewStep(w: World, dt: number): void {
  menuStep(w);
  holdStep(w);
  walkStep(w, dt);
  followServer(w);
  buildAhead(w, dt);
  roundStep(w, dt);
  ease(w, dt);
  finaleStep(w, dt);
  arrives(w);
  refocus(w);
  applyView(w.stage.camera, w.cam.view, aspect(w));
  remeasure(w);
}
