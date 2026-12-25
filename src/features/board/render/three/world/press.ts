// A press in the game's view (board3d.ts, the pad's `press`): what a drag from it lifts. A plug or a key as the pointer moves; an installed part
// on a mouse drag when it is small and the machine is off, else after a hold.
import { snapshot } from '@/app/store';
import type { Grab } from '@/core/render/three/pad';
import type { Pt } from '@/core/render/three/gesture';
import { deviceOf } from '../drag3d';
import { fillsScreen, giveUp } from '../presslift';
import { anchorsOf } from './anchors';
import { cancelFlight } from './flights';
import { idAt } from './pointer';
import type { Scope } from './world';
import type { Drag3D } from './types';

/** `Drag3D` took the pointer: the canvas lets it go. False: refused (it said why), the press goes on as a pan. */
const taken = (s: Scope, ok: boolean, e: PointerEvent): boolean => {
  if (ok) {
    giveUp(s.stage.canvas, e);
  }
  return ok;
};

/** A key or a plug lifted by the pointer `ev`; false: refused. */
const liftGrab = (lift: Drag3D, grab: string, ev: PointerEvent): boolean =>
  grab.startsWith('key:') ? lift.beginKey(Number(grab.slice(4)), ev) : lift.beginCable(grab.slice(6), ev);

/**
 * The press at `at`: a plug or a key lifts as the pointer moves, a finger's too (it is small, and a press on it means to take it). An installed part: a mouse drag on a small one lifts it. On a finger, on a part that fills the screen
 * and on a machine that runs, a drag pans over it (as over the empty board), and holding on it lifts it (or says why it cannot be: the machine
 * must be off).
 */
export function pressAt(s: Scope, lift: Drag3D, p: { at: Pt; e: PointerEvent }): Grab | null {
  cancelFlight(s);
  s.cam.atOverview = false;
  const id = idAt(s, { clientX: p.at.x, clientY: p.at.y }, { raw: false, grab: true });
  if (id === null || id === '') {
    return null;
  }
  if (id.startsWith('cable.') || id.startsWith('key:')) {
    return {
      eager: true,
      lift: (ev) => taken(s, liftGrab(lift, id, ev), ev),
    };
  }
  const dev = deviceOf(id, snapshot.peek());
  if (!dev) {
    return null;
  }
  return {
    eager:
      p.e.pointerType === 'mouse' &&
      snapshot.peek()?.powered !== true &&
      !fillsScreen(anchorsOf(s, dev.id)[0], s.stage),
    lift: (ev) => taken(s, lift.beginDevice(dev, ev), ev),
  };
}
