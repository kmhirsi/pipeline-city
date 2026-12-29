// One frame of the hand (plughand3d.ts): the held plug's phase, then its strands after it.
import { must } from '@/core/render/must';
import { exitAt, setPose } from './cablerig3d';
import { comesDown, fallStep, fallTime, plugTouch } from './plugfall';
import {
  CONFIRM_S,
  STEP_RATE,
  blendTo,
  enter,
  fall,
  finish,
  hideHeld,
  isPlugged,
  restOf,
  sendPlug,
  sendUnplug,
  slide,
} from './plughandcore';
import type * as handTypes from './plughandtypes';
import { hold } from './plughold';
import { CLICK_S, POP_PX, ease, insertOffset, insertTime, mix, pullOffset, reseatOffset } from './plugmotion';
import { markPort } from './plugport';
import { reelFrame } from './plugreel';
import { homeStrands, letOut } from './plugsocket';

/** Seconds: a slide back, a refused plug's slide out, the hand-over to the built cable; a scripted pull (against the latch). */
const RESEAT_S = 0.24,
  EJECT_S = 0.16,
  BLEND_S = 0.3,
  AUTO_PULL_S = 0.3;
/** The most rope steps in a frame (a slow one). */
const STEPS_MAX = 24;

/** One phase's frame. False: the strands are drawn already, or the hold is over. */
type Run = (h: handTypes.HandState, l: handTypes.Live, step: handTypes.Step) => boolean;

/** How far (px) the plug is pulled: by the pointer, or by a scripted pull's ease. */
function travelOf(h: handTypes.HandState, l: handTypes.Live): number {
  const a = h.auto;
  if (!a) {
    return Math.hypot(h.px - h.sx, h.py - h.sy);
  }
  return POP_PX * ease((l.t * a.speed) / AUTO_PULL_S);
}

const pull: Run = (h, l, step) => {
  const p = pullOffset(travelOf(h, l), l.stays);
  if (!p.popped) {
    slide(l, { out: p.out, dt: step.dt });
    return true;
  }
  // the loose cable the sim's answer builds (hidden while held) takes the strands as they are, so nothing hangs again
  h.host.machine()?.rest.set(l.rig.id, restOf(l));
  plugTouch(l, 'out');
  sendUnplug(h.host, l.rig.id);
  enter(l, 'held');
  l.fresh = true;
  hold(h, l, step);
  return true;
};

const reseat: Run = (_, l) => {
  const u = Math.min(1, l.t / RESEAT_S);
  slide(l, { out: reseatOffset(l.from, u) });
  if (u >= 1) {
    plugTouch(l, 'in');
    blendTo(l, homeStrands(l));
  }
  return true;
};

const held: Run = (h, l, step) => {
  hold(h, l, step);
  return true;
};

const insert: Run = (h, l, step) => {
  const dur = insertTime(l.rig.engage);
  slide(l, { out: insertOffset(l.t, dur, l.rig.engage), left: Math.max(0, 1 - l.t / dur), dt: step.dt });
  // (home: the click's nudge starts here, and the sim hears of it when that is over)
  if (l.t >= dur && l.t - step.dt < dur) {
    plugTouch(l, 'in');
  }
  if (l.t >= dur + CLICK_S) {
    sendPlug(h.host, l.rig.id, l.port);
    enter(l, 'wait');
  }
  return true;
};

const wait: Run = (h, l) => {
  slide(l, { out: 0 });
  if (isPlugged(h.host, l.rig.id)) {
    h.host.machine()?.rest.delete(l.rig.id);
    blendTo(l, homeStrands(l));
  } else if (l.t > CONFIRM_S) {
    plugTouch(l, 'out');
    enter(l, 'eject');
  }
  return true;
};

const eject: Run = (_, l) => {
  const u = Math.min(1, l.t / EJECT_S);
  slide(l, { out: u * (2 - u) });
  if (u >= 1) {
    fall(l);
  }
  return true;
};

const falling: Run = (h, l, { dt }) => {
  const was = l.pose.at,
    over = fallStep(l, h.auto);
  comesDown(l, was, { dt, over });
  if (!over) {
    return false;
  }
  // the built cable lies just as the held one does, loose: hand over at once (a cable left as it was built stood seated for a frame)
  setPose(l.pivot, l.pose);
  const mc = h.host.machine();
  if (mc) {
    mc.rest.set(l.rig.id, restOf(l));
    mc.setCable(l.rig.id, false);
  }
  finish(h);
  return false;
};

const blend: Run = (h, l) => {
  // (the ropes swing on under the ease: the cable does not stop dead as its plug goes home)
  const u = l.t / BLEND_S,
    now = l.ropes.map((r) => {
      r.step(l.steps);
      return r.points(l.into);
    });
  l.sleeve.update(mix(now, must(l.home, 'home strands'), ease(u)));
  if (u >= 1) {
    finish(h);
  }
  return false;
};

/** The phases that take the plug to a socket: its cable comes to that socket's length. */
const LETS_OUT: ReadonlySet<handTypes.Phase> = new Set<handTypes.Phase>(['held', 'insert', 'wait']);

const PHASES: Record<handTypes.Phase, Run> = { pull, reseat, held, insert, wait, eject, fall: falling, blend };

/** The strands follow the plug. */
function follow(l: handTypes.Live): void {
  const { rig } = l;
  setPose(l.pivot, l.pose);
  for (const [i, r] of l.ropes.entries()) {
    const exit = must(l.exits[i], 'strand exit');
    r.setEnds(must(rig.fixed[i], 'fixed end'), exitAt(exit, rig.seat, l.pose));
    r.step(l.steps);
  }
  l.sleeve.update(l.ropes.map((r) => r.points(l.into)));
}

/** The rope steps this frame owes, so the ropes run at one pace at every frame rate. */
function countSteps(l: handTypes.Live, dt: number): void {
  const owed = l.into + dt * STEP_RATE;
  l.steps = Math.min(STEPS_MAX, Math.floor(owed));
  l.into = owed - Math.floor(owed);
}

function liveFrame(h: handTypes.HandState, l: handTypes.Live, step: handTypes.Step): void {
  hideHeld(h, true);
  l.t += step.dt;
  countSteps(l, l.phase === 'fall' ? fallTime(l, h.auto) : step.dt);
  if (LETS_OUT.has(l.phase)) {
    letOut(l, step.dt);
  }
  if (PHASES[l.phase](h, l, step)) {
    follow(l);
  }
}

export function handFrame(h: handTypes.HandState, step: handTypes.Step): void {
  if (h.reel) {
    reelFrame(h, h.reel, step.dt);
  } else if (h.live) {
    liveFrame(h, h.live, step);
  }
  markPort(h);
}
