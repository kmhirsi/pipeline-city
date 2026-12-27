// The view and what changes round it (board3d.ts): the overview fits itself again to what the HUD leaves free, the view holds still while the
// player drags something to a place that is in sight, and the key the cards and the pointer line place themselves by.
import { cameraRev, dragging } from '@/app/interaction';
import { viewInset } from '@/app/hover';
import { snapshot } from '@/app/store';
import { settled } from '@/core/render/three/camera';
import { comfortablyVisible } from '@/core/ui/place';
import { anchorsOf, freeRect } from './anchors';
import { serverInView } from './serverview';
import { overview } from './view';
import type { World } from './world';

/** Is a place the dragged thing goes to well inside the part of the screen the HUD leaves free? */
const inSight = (w: World): boolean => {
  const free = freeRect(w),
    { lift } = w.hands,
    { hands } = w.held.racks,
    eye = w.stage.camera.position;
  // (a server that is still shut, or seen from its other side: its places are behind its front)
  if (serverInView() && !lift.takes.some((slot) => hands?.reaches(slot, eye) === true)) {
    return false;
  }
  return lift.targets().some((id) => anchorsOf(w, id).some((a) => a.visible && comfortablyVisible(a, free)));
};

/**
 * A drag starts while the view still moves: a socket in sight must not slide away from the hand, so the view stops where it is, and goes on its way after
 * the drop (if the player has not moved it meanwhile). A socket out of sight: the view ends its way, which may bring it in.
 */
export const holdStep = (w: World): void => {
  const { cam } = w,
    { held } = cam;
  if (dragging.peek() === null) {
    if (held && cam.goal === held.at) {
      cam.goal = held.to;
    }
    cam.held = null;
  } else if (!held && !settled(cam.view, cam.goal) && inSight(w)) {
    cam.held = { at: cam.view, to: cam.goal };
    cam.goal = cam.view;
  }
};

/** The HUD's inset changed while the overview shows: it fits itself again to what is left free (after a drag, not in it). */
const refit = (w: World, insets: string): void => {
  const { cam } = w;
  if (cam.fitKey === insets || dragging.peek() !== null) {
    return;
  }
  cam.fitKey = insets;
  if (cam.atOverview) {
    cam.goal = overview(w);
  }
};

/** What the cards and the pointer line place themselves by; the overview's fit. */
export const remeasure = (w: World): void => {
  const { cam, stage } = w,
    { view } = cam;
  const ins = viewInset.peek(),
    insKey = `${ins.left}|${ins.right}|${ins.top}|${ins.bottom}`;
  const plugged =
    snapshot
      .peek()
      ?.cables.map((c) => Number(c.connected))
      .join('') ?? '';
  const rk = `${view.x.toFixed(1)}|${view.y.toFixed(1)}|${view.z.toFixed(1)}|${view.height.toFixed(1)}|${view.yaw.toFixed(3)}|${view.pitch.toFixed(3)}|${stage.W}|${stage.H}|${insKey}|${w.held.machKey}|${plugged}`;
  refit(w, insKey);
  if (rk !== cam.revKey) {
    cam.revKey = rk;
    cameraRev.value += 1;
  }
};
