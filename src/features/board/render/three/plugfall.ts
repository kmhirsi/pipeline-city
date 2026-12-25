// The fall of a plug let go (plughand3d.ts): it hangs at the tip of its cable's spine (`fall` in plughandcore.ts), which is taken in to a loose
// cable's length, until it lies still.
import { Quaternion } from 'three';
import { must } from '@/core/render/must';
import { dist } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import { looseAt, middle } from './cablerig3d';
import type * as cablerig3dTypes from './cablerig3d';
import { T, V } from './plughandcore';
import type * as handTypes from './plughandtypes';
import { between, ease } from './plugmotion';

/** The longest fall (s), and the longest of a scripted one: its job waits for it. */
const FALL_MAX_S = 3,
  AUTO_FALL_S = 0.6;
/** Seconds the spine of a plug let go takes to come in to its length, and how fast the plug turns with it (per second). */
const TAKE_S = 0.25,
  TURN_RATE = 14;
/** A scripted fall is over once its plug has moved slower than this (units a second) for so long. */
const STILL_V = 60,
  STILL_S = 0.08;

/**
 * The pose of a plug at its falling spine's tip: it turns, as fast as a held one does, the least way that lines its cable up with the tip, so it keeps
 * its roll as it falls. `t`: seconds since it was let go, `dt` this frame's. The place a loose plug may lie at (`looseAt`) takes over in `TAKE_S`.
 */
function tipPose(
  l: handTypes.Live,
  tip: ropeTypes.RopeEnd,
  { t, dt }: { t: number; dt: number },
): cablerig3dTypes.Pose {
  const m = middle(l.exits),
    out = V(m.dir).applyQuaternion(l.pose.q),
    along = V(tip.dir).negate().normalize();
  const turn = new Quaternion().setFromUnitVectors(out, along).multiply(l.pose.q),
    goal = new Quaternion().slerp(turn, l.free),
    q = l.pose.q.clone().slerp(goal, 1 - Math.exp(-TURN_RATE * dt));
  const off = V(m.at).sub(V(l.rig.seat.at)).applyQuaternion(q),
    at = T(V(tip.at).sub(off)),
    lies = looseAt(l.rig, l.exits, { lengths: l.lengths, pose: { at, q } });
  return { at: between(at, lies, ease(t / TAKE_S)), q };
}

/** The spine is taken in from the length it was held at to a loose cable's. */
function takeIn(l: handTypes.Live, sp: ropeTypes.Rope, t: number): void {
  if (l.take) {
    const { from, to } = l.take;
    sp.resize(from + (to - from) * ease(t / TAKE_S));
    if (t >= TAKE_S) {
      l.take = undefined;
    }
  }
}

/** One frame of the fall. True when it is over: the cable rests; for a scripted one, its plug hangs nearly still, or its time is up. */
export function fallStep(l: handTypes.Live, dt: number, auto: handTypes.Auto | null): boolean {
  const sp = must(l.spine, 'spine'),
    // (a scripted fall keeps the job's pace)
    speed = auto?.speed ?? 1,
    t = l.t * speed,
    pace = dt * speed,
    was = l.pose.at;
  takeIn(l, sp, t);
  sp.step(Math.round(l.steps * speed));
  l.pose = tipPose(l, sp.tip(l.into), { t, dt: pace });
  l.still = dist(was, l.pose.at) < STILL_V * pace ? l.still + pace : 0;
  return sp.resting || t > FALL_MAX_S || (auto !== null && (l.still >= STILL_S || t >= AUTO_FALL_S));
}
