// The player's own hand on the camera of a room (docs/render/interact.md "Camera"): the eye stands at a place and looks some way, and each move is
// one of the eye's. It looks round from where it stands, walks round a thing it holds, comes toward a point, steps aside. No move changes the lens
// (a zoom out from a close view alone opens it), so the town out of the window keeps its size. Only the room's walls stop the eye: it goes through
// the furniture, and nothing slows it or moves it aside (the owner's call, 2026-12-26). Pure maths; the view stays an `OrbitView`, whose target is
// the point the eye looks at.
import { LIMITS, distanceOf, eyeOf } from './camera';
import type * as cameraTypes from './camera';

type View = cameraTypes.OrbitView;
type Room = cameraTypes.Room;
export interface P3 {
  x: number;
  y: number;
  z: number;
}
interface Angles {
  yaw: number;
  pitch: number;
}
/** A step along the eye's axes (world units). */
interface Step {
  right?: number;
  up?: number;
  ahead?: number;
}

/** How far up and down the eye looks (rad). */
export const LOOK_PITCH = 1.35;
/** A zoom toward a thing of the room goes on through it: a notch is a step of at least this distance's share (world units). */
const STEP_FROM = 14_000;
/** A walk round a thing by a wall comes nearer to it, down to this share of its distance. */
const ARM_LEAST = 0.25;

const ZERO: P3 = { x: 0, y: 0, z: 0 };
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const tanOf = (fov: number): number => 2 * Math.tan((fov * Math.PI) / 360);
const along = (p: P3, d: P3, k: number): P3 => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });
const dot = (a: P3, b: P3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const minus = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
/** The nearest place in the room: an eye that meets a wall slides along it. */
const within = (p: P3, r: Room): P3 => ({
  x: clamp(p.x, r.x0, r.x1),
  y: clamp(p.y, r.y0, r.y1),
  z: clamp(p.z, r.z0, r.z1),
});

/** The way the eye looks: the screen's right, its up, and ahead (unit vectors). */
export function axesOf({ yaw, pitch }: Angles): { right: P3; up: P3; ahead: P3 } {
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  return {
    right: { x: cy, y: 0, z: -sy },
    up: { x: -sy * sp, y: cp, z: -cy * sp },
    ahead: { x: -sy * cp, y: -sp, z: -cy * cp },
  };
}

/** The view of an eye that stands at `eye`, looks along the angles with the lens `fov`, at a point `dist` ahead. */
function viewFrom(eye: P3, { yaw, pitch, fov }: Angles & { fov: number }, dist: number): View {
  return { ...along(eye, axesOf({ yaw, pitch }).ahead, dist), yaw, pitch, fov, height: dist * tanOf(fov) };
}

/** How far ahead of the eye a point lies, along its line of sight. */
export const depthTo = (v: View, p: P3): number => dot(minus(p, eyeOf(v)), axesOf(v).ahead);

/** The same picture, its target `dist` ahead. */
export const lookingAt = (v: View, dist: number): View => viewFrom(eyeOf(v), v, dist);

/** How far the room goes from `e` along `d`. */
function reachOf(e: P3, d: P3, r: Room): number {
  let far = Infinity;
  for (const [p, q, lo, hi] of [
    [e.x, d.x, r.x0, r.x1],
    [e.y, d.y, r.y0, r.y1],
    [e.z, d.z, r.z0, r.z1],
  ] as const) {
    if (Math.abs(q) > 1e-9) {
      far = Math.min(far, ((q > 0 ? hi : lo) - p) / q);
    }
  }
  return Math.max(0, far);
}

/** The eye looks round from where it stands. */
export const lookBy = (v: View, { yaw, pitch }: Angles): View =>
  viewFrom(
    eyeOf(v),
    { yaw: v.yaw + yaw, pitch: clamp(v.pitch + pitch, -LOOK_PITCH, LOOK_PITCH), fov: v.fov },
    distanceOf(v),
  );

/** The eye steps by `by` (world units), and still looks the same way. */
export function moveBy(v: View, by: P3, r: Room): View {
  const to = along(eyeOf(v), by, 1);
  return viewFrom(within(to, r), v, distanceOf(v));
}

/** So much along each of the eye's axes, as one step. */
function stepOf(a: ReturnType<typeof axesOf>, { right = 0, up = 0, ahead = 0 }: Step): P3 {
  const level = along(ZERO, a.right, right),
    aside = along(level, a.up, up);
  return along(aside, a.ahead, ahead);
}

/** The eye steps by so much along the screen's right, its up and ahead (world units). */
export const stepBy = (v: View, by: Step, r: Room): View => moveBy(v, stepOf(axesOf(v), by), r);

/**
 * The eye walks from the view `base` round the point `about`, to the angles `to`; the point stays where it is on the screen. By a wall the eye
 * comes nearer to it and goes on (it backs off again as the wall gives way: `base` is where the walk began).
 */
export function roundTo(base: View, about: P3, { to, room }: { to: Angles; room: Room }): View {
  const o = minus(about, eyeOf(base)),
    a = axesOf(base),
    // (from the point back to the eye, as the eye's own axes have it: the same after the turn)
    arm = stepOf(axesOf(to), { right: -dot(o, a.right), up: -dot(o, a.up), ahead: -dot(o, a.ahead) }),
    reach = reachOf(within(about, room), arm, room),
    share = clamp(reach, ARM_LEAST, 1),
    eye = along(about, arm, share);
  return viewFrom(within(eye, room), { ...to, fov: base.fov }, distanceOf(base) * share);
}

/** The line of sight through (nx, ny) on the screen (-1 to 1, y up): per unit of depth. */
function rayOf(v: View, { nx, ny, aspect }: { nx: number; ny: number; aspect: number }): P3 {
  const { right, up, ahead } = axesOf(v),
    t = tanOf(v.fov) / 2;
  return along(along(ahead, right, nx * aspect * t), up, ny * t);
}

/** What a zoom goes toward: a point of the machine (`firm`: it stops at its face), or of the room, which it goes through; null: nothing there. */
export interface Aim {
  at: { nx: number; ny: number; aspect: number };
  p: P3 | null;
  firm: boolean;
}

/** The lens after a zoom by `k`: a zoom out opens a close view's narrow one toward the room's, by and by. */
const lensAfter = (fov: number, k: number, lens: number): number =>
  k > 1 && fov < lens ? fov + (lens - fov) * (1 - 1 / k) : fov;

/**
 * The eye comes toward the point `p` (`k` under 1) or backs off from it: what is there shows 1/`k` times as large and stays where it is on the
 * screen.
 */
function zoomAt(v: View, p: P3, { k, lens, room }: { k: number; lens: number; room: Room }): View {
  const e = eyeOf(v),
    { ahead } = axesOf(v),
    depth = Math.max(1e-6, depthTo(v, p)),
    was = depth * tanOf(v.fov),
    height = k < 1 ? Math.min(was, Math.max(LIMITS.heightMin, was * k)) : was * k,
    fov = lensAfter(v.fov, k, lens),
    aside = minus(minus(p, e), along(ZERO, ahead, depth)),
    back = along(p, ahead, -height / tanOf(fov)),
    by = minus(along(back, aside, -height / was), e);
  // (a wall stops it on its way, where the point still stands still)
  const eye = along(e, by, Math.min(1, reachOf(e, by, room))),
    left = minus(p, eye);
  return viewFrom(eye, { yaw: v.yaw, pitch: v.pitch, fov }, Math.max(1, dot(left, ahead)));
}

/** A zoom by `k` (under 1: closer) toward what is aimed at. */
export function zoomFrom(v: View, aim: Aim, { k, lens, room }: { k: number; lens: number; room: Room }): View {
  const { p, firm, at } = aim;
  if (p && firm) {
    return zoomAt(v, p, { k, lens, room });
  }
  const d = rayOf(v, at),
    e = eyeOf(v),
    depth = Math.max(STEP_FROM, p ? depthTo(v, p) : 0);
  if (k > 1) {
    return zoomAt(v, along(e, d, depth), { k, lens, room });
  }
  const by = along(ZERO, d, depth * (1 - k)),
    share = Math.min(1, reachOf(e, by, room));
  return moveBy(v, along(ZERO, by, share), room);
}

/** One frame of the eye's way to `goal`, whose gap shrinks to 1/e in `tau` seconds: the eye itself, its angles and its lens, so a look round stays in its place. */
export function stepEye(v: View, goal: View, { dt, tau }: { dt: number; tau: number }): View {
  const t = 1 - Math.exp(-Math.max(0, dt) / tau),
    mix = (a: number, b: number): number => a + (b - a) * t,
    a = eyeOf(v),
    b = eyeOf(goal),
    from = distanceOf(v),
    ratio = distanceOf(goal) / from;
  return viewFrom(
    { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z) },
    { yaw: mix(v.yaw, goal.yaw), pitch: mix(v.pitch, goal.pitch), fov: mix(v.fov, goal.fov) },
    from * ratio ** t,
  );
}
