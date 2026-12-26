// The view over a swap of the board or the case (`shellmove.ts`): the player keeps the view, so the new one comes in where the old one left.
// Only a case of another size moves it: the view eases to what shows the new case as it showed the old one.
import { clampView } from '@/core/render/three/camera';
import { CASE, CASE_IN } from '../../layout/layout';
import { flyToRoom } from './flights';
import type { CaseBox } from './held';
import { shellPlays } from './shellmove';
import type { Box, OrbitView } from './types';
import { inRoom, overview } from './view';
import type { Scope } from './world';

/** A view shows the case when it takes in this share of its height or more; a closer one shows a place in it. */
const WHOLE = 0.6;

const sameBox = (a: Box, b: Box): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Does the view look at the case (its target is over it)? */
const looksAt = (v: OrbitView, { x, y, w, h }: Box): boolean => v.x >= x && v.x <= x + w && -v.y >= y && -v.y <= y + h;

/**
 * The view `v` of the case `was`, for the case `is` in its place: the same place of the case at the same size on the screen. A close view keeps its
 * scale and its place from the inside's corner, where the board hangs. A view of something else stays.
 */
export function matchView(v: OrbitView, was: CaseBox, is: CaseBox): OrbitView {
  const a = was.outer,
    b = is.outer;
  if (sameBox(a, b) || !looksAt(v, a)) {
    return v;
  }
  if (v.height < a.h * WHOLE) {
    return { ...v, x: v.x + is.inner.x - was.inner.x, y: v.y - (is.inner.y - was.inner.y) };
  }
  return {
    ...v,
    x: b.x + ((v.x - a.x) / a.w) * b.w,
    y: -(b.y + ((-v.y - a.y) / a.h) * b.h),
    height: v.height * Math.max(b.w / a.w, b.h / a.h),
  };
}

/** The room was built again: the camera flies to it (a load, a new game), but the view stays with the player while a swap of the board or the case plays. */
export function frameRoom(s: Scope): void {
  const { cam, held } = s,
    was = held.oldCase;
  if (!was || !shellPlays(s)) {
    flyToRoom(s);
    return;
  }
  if (cam.atOverview) {
    cam.goal = overview(s);
    return;
  }
  const goal = matchView(cam.goal, was, { outer: CASE, inner: CASE_IN });
  if (goal !== cam.goal) {
    // (a view the hand has set keeps its angles, wherever the eye stands)
    cam.goal = cam.hand > 0 ? goal : inRoom(s, clampView(goal));
  }
}
