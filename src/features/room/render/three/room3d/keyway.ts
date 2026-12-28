// The way of a key in the air (`carry.ts`, `mailpath.ts`): straight off one end, one round curve, straight onto the other end, and round the
// case's corner between the desk and the USB port. It is measured by length, so one ease over it moves the key with no stop on the way. Pure.
import { CubicBezierCurve3, CurvePath, LineCurve3, Quaternion, Vector3 } from 'three';
import { HOME, outOf, turned } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { CASE_FRONT } from '../roomplan';
import type { Group } from './types';

/** A point in the room (3D: y up). */
export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** An end of the way: the key's centre there, and the straight stretch it comes in by, as an offset from `at` (the heap: from above; the port: from the west). */
export interface KeyEnd {
  at: P3;
  from: P3;
  /** A port's: where its PC stands (`world/places.ts`). None: it stands on the desk. */
  spot?: Readonly<standTypes.Stand>;
}

/** The way, and the shares of its length where the first straight stretch ends (`off`) and the last one starts (`on`). */
export interface KeyWay {
  path: CurvePath<Vector3>;
  off: number;
  on: number;
  /** It ends in a port: the key's tail trails behind its connector as it turns in there (`follow`). */
  port?: boolean;
  /** The turn of the port's PC (rad). */
  turn?: number;
}

/** How far the curve holds the direction of the straight stretch it leaves. */
const HOLD = 900;
/**
 * The corner of the case: west of it and in front of it, clear of the monitor, and east of the monitor's cable, which hangs behind the port. `TURN`:
 * how wide a key turns there into the port. `LANE`: how much higher a key on its way out goes round it.
 */
const CORNER_X = -3750,
  CORNER_OUT = 1000,
  TURN = 700,
  LANE = 900;

const vec = (p: P3): Vector3 => new Vector3(p.x, p.y, p.z);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** The ease of a whole way: it starts and ends at rest, with no jump of speed (its last tenth takes a fifth of the time). */
export const easeWay = (t: number): number => {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

/** The point the round curve leaves or meets at an end, and its control point there. */
function join(e: KeyEnd): { p: Vector3; hold: Vector3 } {
  const from = vec(e.from),
    p = vec(e.at).add(from);
  return { p, hold: p.clone().add(from.setLength(HOLD)) };
}

/** The smallest and the largest arc a key turns over in, on its way out of the letter and down; `ROUND`: a quarter circle's hold. */
const ARC_MIN = 350,
  ARC_MAX = 700,
  ROUND = 0.55;

/** The way from `a` up, over in a round arc towards `b`, and down onto it (the two straight stretches are upright, so one curve would fold back in a point). */
export function keyWay(a: KeyEnd, b: KeyEnd): KeyWay {
  const { p } = join(a),
    q = join(b),
    side = new Vector3(q.p.x - p.x, 0, q.p.z - p.z),
    r = Math.max(ARC_MIN, Math.min(ARC_MAX, side.length() / 2)),
    over = side.length() > 1 ? side.setLength(r) : new Vector3(0, 0, r),
    up = new Vector3(0, r, 0),
    top = p.clone().add(up).add(over),
    down = p.clone().addScaledVector(over, 2);
  return measured(a, b, [
    new CubicBezierCurve3(p, p.clone().addScaledVector(up, ROUND), top.clone().addScaledVector(over, -ROUND), top),
    new CubicBezierCurve3(top, top.clone().addScaledVector(over, ROUND), down.clone().addScaledVector(up, ROUND), down),
    new CubicBezierCurve3(down, down.clone().setY(down.y - HOLD), q.hold, q.p),
  ]);
}

/** The way from the desk's side (`a`) to the USB port (`b`), round the corner of the case; `out`: a key that comes out, in the higher lane. */
export function portWay(a: KeyEnd, b: KeyEnd, out: boolean): KeyWay {
  const p = join(a),
    q = join(b),
    spot = b.spot ?? HOME,
    corner = new Vector3(...outOf(spot, [CORNER_X, 0, CASE_FRONT + CORNER_OUT])).setY(
      b.at.y + 0.35 * (a.at.y - b.at.y) + (out ? LANE : 0),
    ),
    along = new Vector3(...turned([0, 0.3, -1], spot.turn)).setLength(1400),
    aside = q.p.clone().add(vec(b.from).setLength(TURN));
  const way = measured(a, b, [
    new CubicBezierCurve3(p.p, p.hold, corner.clone().sub(along), corner),
    new CubicBezierCurve3(corner, corner.clone().addScaledVector(along, 1.4), aside, q.p),
  ]);
  return { ...way, port: true, turn: spot.turn };
}

/**
 * The way from where the hand let the key go (`p`, in front of the port or beside it) into the port: one short curve to the start of the straight stretch.
 * From in front of the case it first goes west, clear of the case's corner.
 */
export function shortWay(p: P3, b: KeyEnd): KeyWay {
  const from = vec(p),
    q = join(b),
    hold = vec(b.from).setLength(Math.min(HOLD, from.distanceTo(q.p) / 3)),
    aside = from.clone().lerp(q.p, 1 / 3),
    // (the way out of the port: the PC's own west)
    west = vec(b.from).normalize();
  aside.addScaledVector(west, Math.max(0, q.p.clone().sub(aside).dot(west)));
  return measured({ at: p, from: { x: 0, y: 0, z: 0 } }, b, [new CubicBezierCurve3(from, aside, hold.add(q.p), q.p)]);
}

/** The way back from the hand (`p`) down onto the heap (`b`); from beside the case it goes round the case's corner. */
export function homeWay(p: P3, b: KeyEnd): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>(),
    from = vec(p),
    to = vec(b.at),
    over = to.clone().setY(to.y + HOLD);
  if (p.z > CASE_FRONT + 300) {
    path.add(new CubicBezierCurve3(from, from.clone().lerp(over, 0.5), over, to));
    return path;
  }
  const corner = new Vector3(Math.min(CORNER_X, p.x), (p.y + over.y) / 2, CASE_FRONT + 2 * CORNER_OUT);
  path.add(new CubicBezierCurve3(from, corner, over, to));
  return path;
}

/** The straight stretches put round the curves, and the whole measured. */
function measured(a: KeyEnd, b: KeyEnd, curves: readonly CubicBezierCurve3[]): KeyWay {
  const path = new CurvePath<Vector3>();
  path.add(new LineCurve3(vec(a.at), join(a).p));
  for (const c of curves) {
    path.add(c);
  }
  path.add(new LineCurve3(join(b).p, vec(b.at)));
  const all = path.getLength();
  return { path, off: vec(a.from).length() / all, on: 1 - vec(b.from).length() / all };
}

/** The key at the share `s` (0..1) of the way's length: its centre, and how far it has turned from its pose at the first end to the one at the last. */
export function onWay(w: KeyWay, s: number): { p: Vector3; turn: number } {
  const t = clamp01((s - w.off) / (w.on - w.off));
  return { p: w.path.getPoint(clamp01(s)) ?? new Vector3(), turn: t * t * (3 - 2 * t) };
}

/** The shares of the curves over which a key starts to follow its way into the port, and the most it swings round (rad). */
const FOLLOWS = [0.5, 0.8] as const,
  SWING = 1.3;
const UP = new Vector3(0, 1, 0),
  swing = new Quaternion();

/** How far a key on its way into a port is swung round to look along the way: its tail stays in front of the monitor's cable, and comes in last. */
function follow(w: KeyWay, s: number): number {
  const t = clamp01((s - w.off) / (w.on - w.off)),
    u = clamp01((t - FOLLOWS[0]) / (FOLLOWS[1] - FOLLOWS[0])),
    { x, y, z } = w.path.getTangent(clamp01(s)),
    [ahead, , side] = turned([x, y, z], -(w.turn ?? 0));
  return w.port === true ? u * u * (3 - 2 * u) * Math.max(-SWING, Math.min(SWING, Math.atan2(-side, ahead))) : 0;
}

/** Stand a key at the share `s` of its way, turned from the pose `from` toward `to`. */
export function standOn(
  key: Group,
  [w, s]: readonly [KeyWay, number],
  [from, to]: readonly [Quaternion, Quaternion],
): void {
  const { p, turn } = onWay(w, s);
  key.position.copy(p);
  key.quaternion
    .copy(from)
    .slerp(to, turn)
    .premultiply(swing.setFromAxisAngle(UP, follow(w, s)));
}
