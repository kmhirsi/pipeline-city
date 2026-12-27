// The laptop on the desk in the 3D world (board3d.ts): a click on it flies to its screen, as a double click flies to a part with a
// detailed view, and then opens the real screens (`business/ui`) over the scene.
import { hover, selected } from '@/app/hover';
import { openLaptop as openScreens } from '@/features/business/ui/laptopState';
import { LAPTOP_ID, atScreen, lidWindow } from '@/features/room/render/three/laptop/plan';
import { ROOM_ANGLE } from './consts';
import { flyTo } from './flights';
import { idAt } from './pointer';
import { inFree } from './view';
import type { At } from './types';
import type { Scope } from './world';

/** The share of the free window the lid fills. */
const FILL = 0.94;

/** Flies to the laptop's screen, head on. */
function focusLaptop(s: Scope): void {
  const laptop = s.held.room?.laptop;
  if (!laptop) {
    return;
  }
  const { x, y, z, w, h, yaw, pitch } = lidWindow(laptop.spot);
  flyTo(
    s,
    inFree(s, { x: x - w / 2, y: -y - h / 2, w, h }, { z, from: { yaw, pitch, fov: ROOM_ANGLE.fov }, margin: FILL }),
  );
}

/** A click or a double click at `e`: on the laptop it flies to its screen, and opens the laptop there (below level 4 its screen only says when). False: it is on something else. */
export function sitAtLaptop(s: Scope, e: At): boolean {
  if (!s.held.room?.laptop || idAt(s, e, { grab: true }) !== LAPTOP_ID) {
    return false;
  }
  selected.value = null;
  hover.value = null;
  focusLaptop(s);
  s.cam.pending = (arrived) => {
    if (arrived) {
      openScreens();
    }
  };
  return true;
}

/** Is `id` the laptop, with the camera at its screen or on its way there? */
export const overLaptopScreen = (s: Scope, id: string): boolean => {
  const spot = s.held.room?.laptop?.spot;
  return id === LAPTOP_ID && spot !== undefined && [s.cam.goal, s.cam.view].some((v) => atScreen(spot, v));
};
