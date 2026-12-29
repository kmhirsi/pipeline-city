// The motion of a plug held, slid in, pulled out or run along its cable (plughand3d.ts): pure functions of time and screen distance.
import { must } from '@/core/render/must';
import type * as ropeTypes from '@/core/render/three/rope';

/** Screen distances (px) from the point in front of the socket: the plug squares up from FAR_PX in, and snaps inside SNAP_PX. */
export const SNAP_PX = 70,
  FAR_PX = 260;
/** Pointer travel (px) that pops a seated plug free: one short pull. */
export const POP_PX = 40;
/** The snap zone (px) of a plug that has just come free: it does not go back into the socket that the hand pulls it from, until the pointer has left SNAP_PX once. */
const FRESH_PX = 28;
/** The share of the pull that a plug gives when it must stay in: it strains against its latch. */
const STRAIN = 0.7;
/** Seconds: the slide in (at the least), the click. The click's nudge past home: a share of the plug's engage, and the most of it (units). */
const INSERT_S = 0.18;
export const CLICK_S = 0.05;
const NUDGE = 0.06,
  NUDGE_MAX = 8;

/** 0 to 1, slow at both ends. */
export const ease = (x: number): number => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

/** The point `k` of the way from `p` to `q`. */
export const between = (p: ropeTypes.V3, q: ropeTypes.V3, k: number): ropeTypes.V3 => [
  p[0] + (q[0] - p[0]) * k,
  p[1] + (q[1] - p[1]) * k,
  p[2] + (q[2] - p[2]) * k,
];

/** The strands `k` of the way from `a` to `b`. */
export function mix(a: ropeTypes.V3[][], b: ropeTypes.V3[][], k: number): ropeTypes.V3[][] {
  return a.map((strand, i) => {
    const to = must(b[i], 'blend strand');
    return strand.map((p, j) => between(p, must(to[j], 'blend point'), k));
  });
}

/** One step of a critically damped spring toward `to.goal` at `to.w` per second, exact for any dt: the new value and velocity. */
export function springStep(
  from: { x: number; v: number },
  to: { goal: number; w: number },
  dt: number,
): [number, number] {
  const { goal, w } = to,
    e = from.x - goal,
    k = from.v + w * e,
    d = Math.exp(-w * dt);
  return [goal + (e + k * dt) * d, (from.v - w * k * dt) * d];
}

/** How long a plug takes to slide in over `engage` units: longer for a long run (a mains plug fed through the desk). */
export const insertTime = (engage: number): number => Math.min(0.4, INSERT_S * Math.max(1, engage / 300));

/** A fall runs at full pace for so many seconds, then its clock slows to a stop over so many more: the player's, and a scripted one (its job waits for it). */
const FALL = { from: 0.6, slow: 0.5 },
  AUTO_FALL = { from: 0.4, slow: 0.4 };

/**
 * The clock of a plug's fall, `t` seconds after it was let go: how many seconds of the fall have run (`at`), and whether it has come to its stop. It slows down
 * as `ease` does, so what still moves then comes to rest smoothly, with no cut.
 */
export function fallClock(t: number, auto: boolean): { at: number; over: boolean } {
  const { from, slow } = auto ? AUTO_FALL : FALL,
    u = Math.min(1, Math.max(0, (t - from) / slow));
  return { at: Math.min(t, from) + slow * (u - u ** 3 + u ** 4 / 2), over: u >= 1 };
}

/** Seconds a cable of this length (the mean of its strands') takes to run out of its hole to its end, or to be taken back: a longer one is a longer run. */
export const reelTime = (len: number): number => Math.min(1.8, 0.5 + len / 2600);

/**
 * How far along its run a cable is `t` seconds in (0 to 1). A run takes `run` seconds, eased at both ends, up to the share `pre` of the way; a push-in (`push` more
 * seconds, 0 for none) then takes the plug the rest of the way, speeding into the latch as `insertOffset` does. `pre` 1 and no push: the run alone.
 */
export function reelShare(t: number, { run, push, pre }: { run: number; push: number; pre: number }): number {
  if (t < run || push <= 0) {
    const u = Math.min(1, Math.max(0, t / run));
    return pre * u * u * (3 - 2 * u);
  }
  const u = Math.min(1, (t - run) / push);
  return pre + (1 - pre) * u * u;
}

/** How far out of its socket a plug sliding in is at `t` (the share of its `engage`, 1 to 0, speeding into the latch), then the click's nudge past 0. */
export function insertOffset(t: number, dur = INSERT_S, engage = 0): number {
  if (t < dur) {
    const u = t / dur;
    return 1 - u * u;
  }
  return -Math.min(NUDGE, NUDGE_MAX / Math.max(1, engage)) * Math.sin(Math.PI * Math.min(1, (t - dur) / CLICK_S));
}

/**
 * How far out a plug let go before it came free is at `u` (0 to 1) of its way home, from `from` of its engage: its latch and its cord push it in, slow to start
 * and slow to stop (a real plug has friction in its socket: it does not spring back).
 */
export const reseatOffset = (from: number, u: number): number => from * (1 - ease(u));

/** A seated plug pulled `travel` px: how far it has come out (its engage's share: slowly, against the latch) and whether it has popped free. `stays`: it strains, and stays in. */
export function pullOffset(travel: number, stays = false): { out: number; popped: boolean } {
  const u = Math.min(stays ? STRAIN : 1, Math.max(0, travel) / POP_PX);
  return { out: 0.55 * u * u, popped: !stays && travel >= POP_PX };
}

/** Does a plug this near its socket (px on the screen) go in when it is let go? `fresh`: it has only just come out of it. */
export const snapsAt = (px: number, fresh: boolean): boolean => px <= (fresh ? FRESH_PX : SNAP_PX);

/** How square to its socket a held plug turns: 0 farther than FAR_PX on screen, 1 inside SNAP_PX. */
export function snapWeight(px: number): number {
  const u = Math.min(1, Math.max(0, (FAR_PX - px) / (FAR_PX - SNAP_PX)));
  return u * u * (3 - 2 * u);
}
