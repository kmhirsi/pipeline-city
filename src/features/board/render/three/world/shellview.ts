/* oxlint-disable import/max-dependencies -- the view, the cases and the way between them */
// The view over a swap of the board or the case (`shellmove.ts`): the player keeps the view, so the new one comes in where the old one left.
// Only a case of another size moves it: the view eases to what shows the new case as it showed the old one.
import { inView } from '@/app/machinesView';
import { seenAt, seenFrom } from '@/core/render/three/stand';
import { CASE, CASE_IN, LAYOUT_CASE, LAYOUT_TIER } from '../../layout/layout';
import { isHusk } from '../far/husk';
import { heldAngles } from './eyebox';
import { flyTo, flyToCase, flyToRoom } from './flights';
import { atMachine } from './machineview';
import { spotOf, stillOf } from './pcs';
import { openedLate, serverInView } from './serverview';
import { shellPlays } from './shellmove';
import type { Box, CaseBox, OrbitView } from './types';
import { caseView, inRoom, overview } from './view';
import type { Scope, World } from './world';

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

/**
 * The focus went to the other PC. A view of the room stays; a view of the PC that had the focus moves to the same place of the other one, as near; any
 * other view flies to the whole case.
 */
function swapView(s: Scope): void {
  const { cam, held } = s,
    from = held.swapFrom;
  if (cam.menu || !from || !held.inGame || openedLate(s, held.focus)) {
    return;
  }
  if (atMachine(cam.goal, from)) {
    flyTo(s, seenAt(seenFrom(cam.goal, from), spotOf(held)));
  } else {
    flyToCase(s);
  }
}

/** The room was built again: the camera flies to it (a load, a new game), but the view stays with the player while a swap of the board or the case plays. */
function frameRoom(s: Scope): void {
  const { cam, held } = s,
    was = held.oldCase;
  if (cam.menu) {
    return;
  }
  if (!was || !shellPlays(s)) {
    // (a loaded game with a server in view: the eye is at its rack by now, and the desk's PC comes in behind it)
    if (cam.atOverview || !serverInView()) {
      flyToRoom(s);
    }
    return;
  }
  if (cam.atOverview) {
    cam.goal = overview(s);
    return;
  }
  const spot = spotOf(held),
    here = seenFrom(cam.goal, spot),
    there = matchView(here, was, { outer: CASE, inner: CASE_IN }),
    goal = seenAt(there, spot);
  if (there !== here) {
    // (a view the hand has set keeps its angles, wherever the eye stands)
    cam.goal = cam.hand > 0 ? goal : inRoom(s, heldAngles(held, goal));
  }
}

/** The PC in focus was carried to another place: a view of it goes with it, any other one stays. */
function carryView(s: Scope): void {
  const { cam, held } = s,
    from = held.movedFrom;
  held.movedFrom = null;
  if (from && !cam.menu && atMachine(cam.goal, from)) {
    flyTo(s, seenAt(seenFrom(cam.goal, from), spotOf(held)));
  }
}

/** The focus goes to a PC whose machine has to be built first (`husks.ts`): the eye is on its way to the far one meanwhile. */
function goAhead(w: World): void {
  const { cam, clock, held } = w,
    id = inView.peek(),
    pc = id === held.focus || cam.menu ? null : stillOf(held, id);
  if (pc && isHusk(pc.m) && clock.ahead !== id) {
    clock.ahead = id;
    const own = seenFrom(caseView(w), spotOf(held));
    flyTo(w, seenAt(own, pc.m.spot.at));
  }
}

/** One frame of what the view follows: the PC in focus, and its case. */
export function followCase(w: World): void {
  const { clock, held } = w,
    tierNow = `${LAYOUT_TIER}|${LAYOUT_CASE}`;
  carryView(w);
  goAhead(w);
  if (clock.wasFocus !== held.focus) {
    // (the other PC's tiers are no new case)
    clock.wasFocus = held.focus;
    clock.ahead = null;
    clock.wasTier = tierNow;
    swapView(w);
  } else if (tierNow !== clock.wasTier) {
    clock.wasTier = tierNow;
    frameRoom(w);
  }
}
