// The fall of a plug let go, and what is heard of a plug (plughand3d.ts): it hangs at the tip of its cable's spine (`fall` in plughandcore.ts), which is taken in to a loose
// cable's length, until it lies still. The spine, the plug and the strands go on together by whole rope steps, so the fall is the same at every frame rate.
import { Quaternion } from 'three';
import { contact } from '@/app/audio/contacts';
import { must } from '@/core/render/must';
import { dist } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import { exitAt, looseAt, middle, setPose } from './cablerig3d';
import type * as cablerig3dTypes from './cablerig3d';
import { layFlat, plugBox } from './plugbox';
import { STEP_RATE, T, V } from './plughandcore';
import type * as handTypes from './plughandtypes';
import { between, ease, fallClock } from './plugmotion';

/** Seconds the spine of a plug let go takes to come in to its length, how fast the plug turns with it (per second), and the fastest (radians a second). */
const TAKE_S = 0.25,
  TURN_RATE = 14,
  TURN_MAX = 10;
/** A fall is over early once its plug and the middle of its cable have moved slower than this (units a second) for so long. */
const STILL_V = 60,
  STILL_S = 0.08;

/**
 * The pose of a plug at its falling spine's tip, a rope step on: it turns, as fast as a held one does, the least way that lines its cable up with the tip, so
 * it keeps its roll as it falls, and lies over flat as it comes down on the desk or the floor (`layFlat`). The place a loose plug may lie at (`looseAt`)
 * takes over in `TAKE_S`.
 */
function tipPose(l: handTypes.Live, tip: ropeTypes.RopeEnd): cablerig3dTypes.Pose {
  const m = middle(l.exits),
    out = V(m.dir).applyQuaternion(l.pose.q),
    along = V(tip.dir).negate().normalize();
  const box = plugBox(l.rig, { root: l.plug, strands: l.exits }),
    turn = new Quaternion().setFromUnitVectors(out, along).multiply(l.pose.q),
    hangs = { at: l.pose.at, q: new Quaternion().slerp(turn, l.free) },
    goal = layFlat(box, hangs, { deck: l.rig.deck, toward: middle(l.rig.fixed).at }),
    // (a plug has weight: it does not whip round with the last bit of its cord)
    share = Math.min(
      1 - Math.exp(-TURN_RATE / STEP_RATE),
      TURN_MAX / STEP_RATE / Math.max(1e-6, l.pose.q.angleTo(goal)),
    ),
    q = l.pose.q.clone().slerp(goal, share);
  const off = V(m.at).sub(V(l.rig.seat.at)).applyQuaternion(q),
    at = T(V(tip.at).sub(off)),
    lies = looseAt(l.rig, l.exits, { lengths: l.lengths, pose: { at, q }, box });
  return { at: between(at, lies, ease(l.fell / TAKE_S)), q };
}

/** The spine is taken in from the length it was held at to a loose cable's. */
function takeIn(l: handTypes.Live, sp: ropeTypes.Rope): void {
  if (l.take) {
    const { from, to } = l.take;
    sp.resize(from + (to - from) * ease(l.fell / TAKE_S));
    if (l.fell >= TAKE_S) {
      l.take = undefined;
    }
  }
}

/** The seconds of the fall its cable has still to step to be in time with the clock (`fallClock`; a scripted fall keeps the job's pace). */
export const fallTime = (l: handTypes.Live, auto: handTypes.Auto | null): number =>
  Math.max(0, fallClock(l.t * (auto?.speed ?? 1), auto !== null).at - l.fell - l.into / STEP_RATE);

/** One rope step of the spine, the plug at its tip and the strands that follow it. */
function oneStep(l: handTypes.Live, sp: ropeTypes.Rope): void {
  const { rig } = l,
    [first] = l.ropes,
    was = first?.points()[first.n >> 1];
  l.fell += 1 / STEP_RATE;
  takeIn(l, sp);
  sp.step();
  l.before = l.pose;
  l.pose = tipPose(l, sp.tip());
  for (const [i, r] of l.ropes.entries()) {
    r.setEnds(must(rig.fixed[i], 'fixed end'), exitAt(must(l.exits[i], 'strand exit'), rig.seat, l.pose));
    r.step();
  }
  const now = first?.points()[first.n >> 1],
    far = Math.max(dist(l.before.at, l.pose.at), was && now ? dist(was, now) : 0);
  l.still = far < STILL_V / STEP_RATE ? l.still + 1 / STEP_RATE : 0;
}

/** Draw the plug and its strands as they are `l.into` of the way through the last step. */
function draw(l: handTypes.Live): void {
  const from = l.before ?? l.pose;
  setPose(l.pivot, { at: between(from.at, l.pose.at, l.into), q: from.q.clone().slerp(l.pose.q, l.into) });
  l.sleeve.update(l.ropes.map((r) => r.points(l.into)));
}

/** One frame of the fall, drawn. True when it is over: the plug and its cable are still, or the clock has brought them to a stop. */
export function fallStep(l: handTypes.Live, auto: handTypes.Auto | null): boolean {
  const sp = must(l.spine, 'spine');
  for (let k = 0; k < l.steps; k++) {
    oneStep(l, sp);
  }
  draw(l);
  return l.still >= STILL_S || fallClock(l.t * (auto?.speed ?? 1), auto !== null).over;
}

/** Tells what the held plug touches now (`contacts.ts`). */
export const plugTouch = (l: handTypes.Live, at: 'in' | 'out' | 'lie'): void => {
  contact({ what: 'plug', cable: l.rig.id, at });
};

/** A falling plug has come down when it goes this much slower than it fell. */
const LANDED = 0.35;

/** The plug's fall, told once: it comes down (`was`: where it was `dt` seconds ago; `over`: the fall ends). */
export function comesDown(l: handTypes.Live, was: ropeTypes.V3, { dt, over }: { dt: number; over: boolean }): void {
  if (l.fast === null || dt <= 0) {
    return;
  }
  const v = dist(was, l.pose.at) / dt,
    fast = Math.max(l.fast ?? 0, v);
  const down = over || (fast > 0 && l.t > dt * 2 && v < fast * LANDED);
  l.fast = down ? null : fast;
  if (down) {
    plugTouch(l, 'lie');
  }
}
