/* oxlint-disable import/max-dependencies -- each gesture has a module of its own */
// The pad's host for the game's view (board3d.ts; `core/render/three/pad.ts` gives the same pointers on every stage): this says what they do
// to the game's view. A drag pans, a right drag (or shift) turns, the wheel zooms at the pointer, a click picks.
import { placeHand } from '@/app/placeHand';
import { lastError } from '@/app/say';
import type { PadHost } from '@/core/render/three/pad';
import type { Drag3D } from '../drag3d';
import { clickAt } from './click';
import { focusAt } from './focus';
import { sitAtLaptop } from './laptop';
import { beginMove, endMove, panMove, turnMove, twistMove } from './moves';
import { pressPlace } from './placehand';
import type * as placehandTypes from './placehand';
import { pressAt } from './press';
import { zoomToward } from './zoom';
import type { At, Scope } from './types';

type PlaceHand = placehandTypes.PlaceHand;

/** With a whole machine in the hand a press on a place puts it there, or says why not. False: the hand is empty. */
function putDown(s: Scope, places: PlaceHand, e: At): boolean {
  if (!placeHand.peek()) {
    return false;
  }
  const why = pressPlace(s, places, e);
  if (why !== null) {
    lastError.value = why;
  }
  return true;
}

/** What the pointers do to the game's view; `lift` carries what a press lifts, `places` a whole machine. */
export const gestures = (s: Scope, lift: Drag3D, places: PlaceHand): PadHost => ({
  press: (at, e) => pressAt(s, { lift, places }, { at, e }),
  begin: (kind, at) => {
    beginMove(s, kind, at);
  },
  pan: (dx, dy) => {
    panMove(s, dx, dy);
  },
  turn: (dx, dy) => {
    turnMove(s, dx, dy);
  },
  zoom: (k, at) => {
    zoomToward(s, { clientX: at.x, clientY: at.y }, { k, on: s.grip.pinch });
  },
  twist: (rad) => {
    twistMove(s, rad);
  },
  end: () => {
    endMove(s);
  },
  tap: (_at, e) => {
    if (!putDown(s, places, e) && !sitAtLaptop(s, e)) {
      clickAt(s, e, {
        toast: (text, x, y) => {
          lift.toast(text, x, y);
        },
      });
    }
  },
  focus: (_at, e) => {
    if (!placeHand.peek() && !sitAtLaptop(s, e)) {
      focusAt(s, e);
    }
  },
});
