// What makes a rope that is held or let go move as a real cord, heavy and well damped (rope.ts `Rope`, its `cord` option): the friction inside its
// jacket and the grip of what it lies on. A cable that hangs still (`hang`) has no need of it. Pure maths, no Three.
import type { Chain } from './ropesolve';

/**
 * How much of the difference between a point's speed and its neighbours' the jacket takes in a step (under 1): it stills the ripples and the spring
 * of the bends, and leaves the fall and the swing of the whole cable as they are.
 */
const INNER = 0.6;
/** What a point that lies on something loses of its slide in a step: a share of it, and the least (in weights: a slow slide stops, a creep never starts). */
const DRAG = 0.06,
  HOLD = 0.6;
/** The most a point of a cord let go moves in a step, in weights: the speed at which the air's damping holds a fall (rope.ts keeps 0.96 of a speed). */
const FASTEST = 24;

/** The touch and the speeds of a cord's points. */
export interface CordState {
  /** Which points lie on something in this step (`keepOff` marks them). */
  readonly touch: Uint8Array;
  /** The points' speeds, a scratch buffer. */
  readonly v: Float64Array;
}

export const cordState = (n: number): CordState => ({ touch: new Uint8Array(n), v: new Float64Array(n * 3) });

const read = (a: Float64Array, i: number): number => a[i] ?? 0;

/** The jacket's friction, before a step: each point's speed (its place a step before, `prev`, holds it) comes toward its neighbours'. */
export function calm({ n, p, prev, pinned }: Chain, { v, touch }: CordState): void {
  for (let o = 0; o < n * 3; o++) {
    v[o] = read(p, o) - read(prev, o);
  }
  for (let i = 0; i < n; i++) {
    if (pinned[i] === 1) {
      continue;
    }
    // (a pinned neighbour is moved by hand and has no speed of its own here: it does not count)
    const a = i > 0 && pinned[i - 1] !== 1 ? i - 1 : i,
      b = i + 1 < n && pinned[i + 1] !== 1 ? i + 1 : i;
    for (let j = 0; j < 3; j++) {
      const own = read(v, i * 3 + j),
        // (an end of the free run has one neighbour: half the pull)
        mean = (read(v, a * 3 + j) + read(v, b * 3 + j)) / 2;
      prev[i * 3 + j] = read(p, i * 3 + j) - (own + (mean - own) * INNER);
    }
  }
  touch.fill(0);
}

/**
 * What holds the cord back, after a step. A point that lies on something loses a share of a fast slide, and all of a slow one. A cord with a `free` end
 * moves no faster than it falls: a bend let go opens, it does not spring. `weight`: the cord's, in a step.
 */
export function grip(
  { n, p, prev, pinned }: Chain,
  { touch }: CordState,
  { weight, free }: { weight: number; free: boolean },
): void {
  const most = free ? weight * FASTEST : Infinity;
  for (let i = 0; i < n; i++) {
    if (pinned[i] === 1) {
      continue;
    }
    const o = i * 3,
      moved = Math.hypot(
        read(p, o) - read(prev, o),
        read(p, o + 1) - read(prev, o + 1),
        read(p, o + 2) - read(prev, o + 2),
      );
    if (moved === 0) {
      continue;
    }
    const slid = touch[i] === 1 ? Math.max(0, 1 - DRAG - (HOLD * weight) / moved) : 1,
      keep = Math.min(slid, most / moved);
    if (keep >= 1) {
      continue;
    }
    for (let j = o; j < o + 3; j++) {
      p[j] = read(prev, j) + (read(p, j) - read(prev, j)) * keep;
    }
  }
}
