// The laptop on the desk in the 3D world (board3d.ts): a click on it flies to its screen, as a double click flies to a part with a detailed view.
import { hover, selected } from '@/app/hover';
import { LAPTOP_ID, atScreen, lidWindow } from '@/features/room/render/three/laptop/plan';
import { ROOM_ANGLE } from './consts';
import { flyTo } from './flights';
import { idAt } from './pointer';
import { inFree } from './view';
import type { At } from './types';
import type { Scope } from './world';

/** The share of the free window the lid fills. */
const FILL = 0.94;

/** Flies to the laptop's screen, head on. False: there is no laptop. */
function focusLaptop(s: Scope): boolean {
  const laptop = s.held.room?.laptop;
  if (!laptop) {
    return false;
  }
  const { x, y, z, w, h, yaw, pitch } = lidWindow(laptop.spot);
  flyTo(
    s,
    inFree(s, { x: x - w / 2, y: -y - h / 2, w, h }, { z, from: { yaw, pitch, fov: ROOM_ANGLE.fov }, margin: FILL }),
  );
  return true;
}

/** A click or a double click at `e`: on the laptop it flies to its screen. False: it is on something else. */
export function openLaptop(s: Scope, e: At): boolean {
  if (!s.held.room?.laptop || idAt(s, e, { grab: true }) !== LAPTOP_ID) {
    return false;
  }
  selected.value = null;
  hover.value = null;
  return focusLaptop(s);
}

/** Is `id` the laptop, with the camera at its screen or on its way there? */
export const overLaptopScreen = (s: Scope, id: string): boolean => {
  const spot = s.held.room?.laptop?.spot;
  return id === LAPTOP_ID && spot !== undefined && [s.cam.goal, s.cam.view].some((v) => atScreen(spot, v));
};
