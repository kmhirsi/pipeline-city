// The eye's way to its goal, a frame at a time (`frameView.ts`): the player's own, and a flight's.
import { settled, stepView } from '@/core/render/three/camera';
import { stepEye } from '@/core/render/three/freelook';
import { keepWhole } from '@/core/render/three/sight';
import { eyeRoom } from '@/features/room/render/three/roomplan';
import { sweepStep } from './menuview';
import { inRoom, keeping } from './view';
import type { OrbitView, Scope } from './types';

/**
 * The view one frame on. The player's own way is free: nothing shapes it (`stepEye`). A flight's stays out of the furniture; on its way to the
 * overview (from the title, from close, or to fit the HUD's new inset) the target may pass the height of the desk's top: the view goes past it and
 * does not shrink in the desk's shadow (`keepWhole`).
 */
const nextView = (s: Scope, dt: number): OrbitView => {
  const { view, goal, atOverview, hand } = s.cam;
  if (hand > 0) {
    return stepEye(view, goal, { dt, tau: hand });
  }
  const eased = stepView(view, goal, dt);
  return atOverview && !(import.meta.env.DEV && s.cam.unclamped)
    ? keepWhole(eased, eyeRoom(), keeping(s, false, goal.y))
    : inRoom(s, eased, false);
};

/** The eye eases toward its goal; a flight that has arrived says so. */
export const ease = (s: Scope, dt: number): void => {
  const { cam } = s,
    { goal } = cam,
    view = sweepStep(s, dt) ?? nextView(s, dt);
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
