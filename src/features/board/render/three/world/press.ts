/* oxlint-disable import/max-dependencies -- a press may lift any kind of thing, each kind in its own module */
// A press in the game's view (board3d.ts, the pad's `press`): what a drag from it lifts. A plug or a key as the pointer moves; an installed part
// on a mouse drag when it is small and the machine is off, else after a hold.
import { selected } from '@/app/hover';
import { placeHand } from '@/app/placeHand';
import { snapshot } from '@/app/store';
import type { Grab } from '@/core/render/three/pad';
import type { Pt } from '@/core/render/three/gesture';
import { deviceOf, liveRefusal } from '../drag/device';
import { fillsScreen, giveUp } from '../presslift';
import { anchorsOf } from './anchors';
import { cancelFlight } from './flights';
import { wholeGrab } from './placedrag';
import type { PlaceHand } from './placehand';
import { idAt, pullsAt } from './pointer';
import type { Drag3D, Scope } from './types';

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

/** Is this thing fitted: a part in its socket, a plug that is in, the key in the port? A loose plug and a key of the heap are not. */
export const fitted = (id: string): boolean => {
  const s = snapshot.peek();
  if (id.startsWith('cable.')) {
    return s?.cables.find((c) => c.id === id.slice(6))?.connected === true;
  }
  return id.startsWith('key:') ? s?.plugged?.id === Number(id.slice(4)) : deviceOf(id, s) !== null;
};

/** Has the player picked it with a click (its card is open)? */
const picked = (id: string): boolean => {
  const s = snapshot.peek(),
    now = selected.peek();
  return now !== null && (now === id || (deviceOf(id, s)?.id ?? id) === deviceOf(now, s)?.id);
};

/**
 * The press at `at`. A loose plug and a key lift as the pointer moves: they are small, and a press on one means to take it. So does a mouse on the plug that is in
 * its socket (`onPlug`: the plug itself, near enough to see): one short drag pulls it out. Any other fitted thing stays where it is under a drag, which moves the view as it does over the empty board: the player looks round the machine all the time and takes a part out now and then. To
 * take it out with a mouse, click it, then drag it; with a finger, hold on it, then drag. A picked part that fills the screen, and one of a machine that runs,
 * lifts after a hold (or says why it cannot be: the machine must be off). A hold on a case or on a rack takes the whole of it to another place (`placedrag.ts`).
 */
export function pressAt(
  s: Scope,
  { lift, places }: { lift: Drag3D; places: PlaceHand },
  p: { at: Pt; e: PointerEvent },
): Grab | null {
  cancelFlight(s);
  s.cam.atOverview = false;
  const at = { clientX: p.at.x, clientY: p.at.y },
    id = idAt(s, at, { raw: false, grab: true });
  if (placeHand.peek()) {
    return null;
  }
  if (id === null || id === '') {
    return wholeGrab(s, places, at);
  }
  const mouse = p.e.pointerType === 'mouse',
    free = !fitted(id) || picked(id) || (mouse && id.startsWith('cable.') && pullsAt(s, at, id));
  // (a mouse has the click to pick a thing with: a drag, or a button held a little long, on a thing that is not picked moves the view and nothing else)
  if (mouse && !free) {
    return null;
  }
  if (id.startsWith('cable.') || id.startsWith('key:')) {
    return {
      eager: free,
      lift: (ev) => taken(s, liftGrab(lift, id, ev), ev),
    };
  }
  const now = snapshot.peek(),
    dev = deviceOf(id, now);
  if (!dev || !now) {
    return wholeGrab(s, places, at);
  }
  // (a server lets go of its drives, fans and supplies while it runs)
  const loose = !now.powered || liveRefusal(dev, now) === null;
  return {
    eager: mouse && loose && !fillsScreen(anchorsOf(s, dev.id)[0], s.stage),
    lift: (ev) => taken(s, lift.beginDevice(dev, ev), ev),
  };
}
