// A cable that hangs (docs/render/three.md): a chain of points settled by Verlet steps under gravity, its segments held at
// their length, its bends eased by a stiffness, kept out of the boxes and off the planes it lies on. Each end leaves its plug straight (two points
// pinned along the plug's direction); an end left free hangs, its plug where it falls. Pure maths, no Three: the same inputs give the same curve.

import { must } from '../must';
import { num } from './cloth/num';
import { calm, cordState, grip } from './ropecord';
import type * as ropecordTypes from './ropecord';
import { add, dist, mul, startCurve } from './ropecurve';
import { standing } from './ropefall';
import { pinDown, relax } from './ropesolve';
import type * as solve from './ropesolve';
import type { Plane, RopeEnd, RopeSpec, Solid, V3 } from './ropetypes';

export { dist, lengthOf, naturalLength } from './ropecurve';
export type { Plane, RopeEnd, RopeSpec, Solid, V3 } from './ropetypes';

/** The boxes a cable of radius `r`, `reach` long from `c`, can meet (with a margin for the first swings). */
export function solidsNear(solids: readonly Solid[], { c, reach, r }: { c: V3; reach: number; r: number }): Solid[] {
  const k = reach * 1.25 + r;
  return solids.filter((x) => ([0, 1, 2] as const).every((j) => x.min[j] - r < c[j] + k && x.max[j] + r > c[j] - k));
}

/** The boxes the still cable of `s` can meet: it stays within its length of its ends. The others change nothing of how it hangs. */
export function met({ a, b, length, r = 0, solids = [] }: RopeSpec): Solid[] {
  const long = Math.max(length, b ? dist(a.at, b.at) * 1.0005 : 0, 1);
  return solidsNear(solids, b ? { c: mul(add(a.at, b.at), 0.5), reach: long / 2, r } : { c: a.at, reach: long, r });
}

/**
 * A cable's Verlet chain (`hang`, ropesettle.ts), on flat arrays: the points' x, y, z in turn. `hang` steps one to rest; a held cable keeps one and steps
 * it a few times a frame while its ends move (`setEnds`). A box farther than the cable can reach is left out.
 */
export class Rope {
  readonly n: number;
  /** The cable's length (between its end points, along the chain). */
  length: number;
  /** The points, now and a step before, and the radius (ropesolve.ts). */
  private readonly chain: solve.Chain;
  private pins: solve.Pin[] = [];
  private rest: number[] = [];
  private seg: number;
  private readonly lead: number;
  private readonly stiff: number;
  private readonly bend: number;
  private readonly sag: number;
  private readonly down: V3;
  private g: V3 = [0, 0, 0];
  private readonly planes: Plane[];
  /** Every box, and the ones within reach (`reachable`). */
  private readonly all: Solid[];
  private solids: Solid[];
  private readonly live: boolean;
  /** A cord in the hand or let go: its damping (ropecord.ts). Null: a cable that settles once. */
  private readonly cord: ropecordTypes.CordState | null;
  private rest2 = 0;
  /** Steps since the ends last moved, and whether the points have come to rest since. */
  private age = 0;
  private rested = false;

  /**
   * The rope of `s`, from its start curve or from `start` (n points, a cable already hanging). A `live` rope keeps every box within its length
   * of `a`, since its other end will move (and again at each new end). `push`: how far its free end moves in a step at the start (less toward `a`).
   * `cord`: it moves as a heavy, damped cord (ropecord.ts).
   */
  constructor(s: RopeSpec, o: { live?: boolean; cord?: boolean; start?: readonly V3[]; push?: V3 } = {}) {
    this.n = Math.max(6, s.n ?? 28);
    this.stiff = Math.min(1, Math.max(0, s.stiff ?? 0.3));
    const { n } = this,
      { a, b } = s,
      chord = b ? dist(a.at, b.at) : 0;
    this.length = Math.max(s.length, chord * 1.0005, 1);
    this.seg = this.length / (n - 1);
    this.sag = s.sag ?? 1;
    this.down = s.down ?? [0, -1, 0];
    this.lead = Math.min(s.lead ?? this.seg, this.length * 0.3);
    const p = startCurve(s, { n, length: this.length, lead: this.lead, down: this.down }, o.start ?? s.start);
    this.cord = o.cord === true ? cordState(n) : null;
    this.chain = {
      n,
      p,
      prev: p.map((x, i) => x - ((o.push?.[i % 3] ?? 0) * Math.floor(i / 3)) / (n - 1)),
      kb: new Float64Array(n * 3),
      pinned: new Uint8Array(n),
      r: s.r ?? 0,
      ...(this.cord ? { touch: this.cord.touch } : {}),
    };
    this.weigh();
    // the bend limit: no joint turns more than `maxTurn` (a cable bends round, it never folds), held as a least distance between every other point
    this.bend = Math.cos((0.45 + (1 - this.stiff) * 0.55) / 2);
    this.live = Boolean(o.live);
    this.planes = s.planes ?? [];
    this.all = standing(s.solids ?? [], this.planes, this.chain.r);
    this.solids = this.live ? this.reachable(a.at, this.length) : standing(met(s), this.planes, this.chain.r);
    this.setEnds(a, b);
  }

  /** `solidsNear`, of this rope's boxes. */
  private reachable(c: V3, reach: number): Solid[] {
    return solidsNear(this.all, { c, reach, r: this.chain.r });
  }

  /** Each free segment's length: its share of what the straight leads out of the plugs leave of the length (the leads are part of it). */
  private share(): void {
    const { n, length } = this,
      { pinned } = this.chain,
      held = (i: number): boolean => pinned[i] === 1 && pinned[i + 1] === 1;
    let fixed = 0,
      free = 0;
    for (let i = 0; i + 1 < n; i++) {
      if (held(i)) {
        fixed += this.rest[i] ?? 0;
      } else {
        free++;
      }
    }
    this.seg = Math.max(length - fixed, length * 0.2) / free;
    this.rest = this.rest.map((x, i) => (held(i) ? x : this.seg));
    this.weigh();
  }

  /** Gravity per step and the rest threshold, from the segment's length. */
  private weigh() {
    const w = this.seg * 0.012 * this.sag,
      d = this.down;
    this.g = [d[0] * w, d[1] * w, d[2] * w];
    this.rest2 = (this.seg * 1e-4) ** 2;
  }

  /** Move the ends (each leaves straight along its direction); `b` null lets that end go free. */
  setEnds(a: RopeEnd, b: RopeEnd | null): void {
    const { n, lead } = this,
      { pinned } = this.chain;
    const pins: solve.Pin[] = [
      [0, a.at],
      [1, add(a.at, mul(a.dir, lead))],
    ];
    if (b) {
      pins.push([n - 1, b.at], [n - 2, add(b.at, mul(b.dir, lead))]);
    }
    const moved =
      pins.length !== this.pins.length ||
      pins.some(([i, q], k) => {
        const [j, was] = must(this.pins[k], 'pin');
        return j !== i || dist(q, was) > 1e-9;
      });
    if (!moved) {
      return;
    }
    pinned.fill(0);
    for (const [i] of pins) {
      pinned[i] = 1;
    }
    this.pins = pins;
    const held = (i: number): V3 =>
      must(
        pins.find(([j]) => j === i),
        'pin',
      )[1];
    this.rest = Array.from({ length: n - 1 }, (_, i) =>
      pinned[i] === 1 && pinned[i + 1] === 1 ? dist(held(i), held(i + 1)) : 0,
    );
    this.share();
    if (this.live) {
      this.solids = this.reachable(a.at, this.length);
    }
    this.age = 0;
    this.rested = false;
    pinDown(this.chain, this.pins);
  }

  /** Have the points come to rest since the ends last moved? */
  get resting(): boolean {
    return this.rested;
  }

  /** Up to `k` steps (none once at rest). Returns whether it is at rest. */
  step(k = 1): boolean {
    const { n } = this,
      { p, prev, pinned } = this.chain,
      [gx, gy, gz] = this.g;
    for (let s = 0; s < k && !this.rested; s++) {
      if (this.cord) {
        calm(this.chain, this.cord);
      }
      // move: the velocity (damped) and gravity
      let still = true;
      for (let i = 0; i < n; i++) {
        if (pinned[i] === 1) {
          continue;
        }
        const o = i * 3,
          x = num(p, o),
          y = num(p, o + 1),
          z = num(p, o + 2),
          vx = x - num(prev, o),
          vy = y - num(prev, o + 1),
          vz = z - num(prev, o + 2);
        if (vx * vx + vy * vy + vz * vz > this.rest2) {
          still = false;
        }
        prev[o] = x;
        prev[o + 1] = y;
        prev[o + 2] = z;
        p[o] = x + vx * 0.96 + gx;
        p[o + 1] = y + vy * 0.96 + gy;
        p[o + 2] = z + vz * 0.96 + gz;
      }
      // at rest: what is left of the steps would move no point by a ten-thousandth of a segment
      if (still && this.age > 40) {
        this.rested = true;
        break;
      }
      this.age++;
      this.constrain();
      if (this.cord) {
        grip(this.chain, this.cord, { weight: Math.hypot(gx, gy, gz), free: pinned[n - 1] !== 1 });
      }
    }
    return this.rested;
  }

  /** Take in or pay out the cable to a new length, as it hangs. */
  resize(length: number): void {
    this.length = Math.max(length, 1);
    this.share();
    this.age = 0;
    this.rested = false;
  }

  /** The points, from `a`. `k`: how far into the last step (1: its end), for a frame that falls between two steps. */
  points(k = 1): V3[] {
    return Array.from({ length: this.n }, (_, i) => this.pointIn(i, k));
  }

  /** The point `i`, `k` of the way through the last step. */
  private pointIn(i: number, k: number): V3 {
    const now = pointAt(this.chain.p, i);
    return k === 1 ? now : add(mul(pointAt(this.chain.prev, i), 1 - k), mul(now, k));
  }

  /** The last point and the way the cable runs into it (a free end's plug hangs along it). `k`: as in `points`. */
  tip(k = 1): { at: V3; dir: V3 } {
    const { n } = this,
      at = this.pointIn(n - 1, k),
      [x, y, z] = this.pointIn(n - 2, k),
      d: V3 = [at[0] - x, at[1] - y, at[2] - z],
      l = Math.hypot(...d) || 1;
    return { at, dir: [d[0] / l, d[1] / l, d[2] / l] };
  }

  /** The constraints (`relax`), on the chain as it is held now. */
  private constrain(): void {
    const { rest, seg, stiff, bend, pins, planes, solids } = this;
    relax(this.chain, { rest, seg, stiff, bend, pins, planes, solids });
  }
}

/** The point `i` of the flat array `p`. */
function pointAt(p: Float64Array, i: number): V3 {
  return [num(p, i * 3), num(p, i * 3 + 1), num(p, i * 3 + 2)];
}
