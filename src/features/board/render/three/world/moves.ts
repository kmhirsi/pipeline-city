// The view's moves by the player's hand (board3d.ts): a drag steps the eye aside with the surface it holds, a right drag on the machine walks the
// eye round what it holds, and a right drag on anything else looks round from where the eye stands. The room's walls alone stop it
// (`core/render/three/freelook.ts`). The walk by the keys: `walk.ts`.
import { settled } from '@/core/render/three/camera';
import { depthTo, lookBy, lookingAt, roundTo, stepBy } from '@/core/render/three/freelook';
import type { PadHost } from '@/core/render/three/pad';
import { TURN, turnOf } from '@/core/render/three/gesture';
import { freeRect } from './anchors';
import { byHand } from './flights';
import { surfaceAt } from './pointer';
import { handRoom } from './rackview';
import type { Scope } from './world';
import type { Pt } from './types';

/** The kind of gesture the pad starts (`PadHost.begin`). */
type PadKind = Parameters<NonNullable<PadHost['begin']>>[0];

/** A drag across the stage's height looks this many of the lens's own angles round: a close view's narrow lens turns slower. */
const LOOK = 3;
/** What is out of the window moves with a drag, and is looked at, as a thing this far off (world units: past the far wall). */
const FAR = 90_000;

/** A gesture starts about `at`: a flight in the air is caught where it is. */
export function beginMove(s: Scope, kind: PadKind, at: Pt): void {
  byHand(s);
  const { grip, cam } = s,
    hold = surfaceAt(s, { clientX: at.x, clientY: at.y }),
    { p, firm } = hold;
  grip.busy = true;
  grip.depth = p ? Math.max(1, depthTo(cam.goal, p)) : FAR;
  grip.pinch = kind === 'pinch' ? hold : null;
  grip.round = kind === 'turn' && p && firm ? { base: cam.goal, about: p } : null;
}

/** The grabbed surface follows the pointer: the eye steps aside at its depth. */
export function panMove(s: Scope, dx: number, dy: number): void {
  const { cam, grip, stage } = s,
    k = (grip.depth * 2 * Math.tan((cam.goal.fov * Math.PI) / 360)) / stage.H;
  cam.goal = stepBy(cam.goal, { right: -dx * k, up: dy * k }, handRoom(s));
}

/** A turn by a drag of (dx, dy) px: a walk round what it holds, or a look round. */
export function turnMove(s: Scope, dx: number, dy: number): void {
  const { cam, grip } = s,
    { yaw, pitch } = turnOf(dx, dy, s.stage.H);
  if (grip.round) {
    cam.goal = roundTo(grip.round.base, grip.round.about, { to: lookBy(cam.goal, { yaw, pitch }), room: handRoom(s) });
    return;
  }
  const k = (LOOK * cam.goal.fov * Math.PI) / 180 / TURN;
  cam.goal = lookBy(cam.goal, { yaw: yaw * k, pitch: pitch * k });
}

/** Two fingers twist: the pinch moves the goal meanwhile, so each step is a walk of its own, round what the fingers hold. */
export function twistMove(s: Scope, rad: number): void {
  const { cam, grip } = s,
    about = grip.pinch?.p ?? cam.goal;
  cam.goal = roundTo(cam.goal, about, { to: lookBy(cam.goal, { yaw: rad, pitch: 0 }), room: handRoom(s) });
}

/** The gesture is over. */
export function endMove(s: Scope): void {
  const { grip } = s;
  grip.busy = false;
  grip.pinch = null;
  grip.round = null;
}

/**
 * The least distance of the target: on a machine, and on a thing of the room (8 cm). The near plane goes by it (`applyView`), and an eye that stood in the chair had
 * one so near that the depth could not tell the door's leaf and the skirting from the wall 6 mm behind them: they fought in stripes.
 */
const LEAST = { machine: 100, room: 1500 } as const;

/** The hand has moved the view, and it rests now: its target goes to what is in the middle of the picture (the window's blur reads how far that is). */
export function refocus(s: Scope): void {
  const { cam, grip } = s;
  if (!grip.stale || grip.busy || grip.walked || !settled(cam.view, cam.goal)) {
    return;
  }
  grip.stale = false;
  const f = freeRect(s),
    { p, firm } = surfaceAt(s, { clientX: f.x + f.w / 2, clientY: f.y + f.h / 2 });
  cam.goal = lookingAt(cam.goal, p ? Math.max(LEAST[firm ? 'machine' : 'room'], depthTo(cam.goal, p)) : FAR);
}
