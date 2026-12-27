// Where a key in the hand is (keygrip.ts): it comes to the port's depth as the pointer comes near the port, in front of the cases and never in one.
import { Vector3 } from 'three';
import { CASE } from '@/features/board/render/layout/layout';
import { portEnd } from '@/features/room/render/three/room3d/portkey';
import { CASE_FRONT } from '@/features/room/render/three/roomplan';
import { machinesOf, spotOf } from './pcs';
import type { Scope } from './world';

/** How far a key keeps off a case, and how high it is carried over the desk at least. */
const OFF = 600,
  OVER = 300;

/** Where a key lines up with the port of the PC in focus, or of the `other` one. */
export function lineUp({ held }: Scope, other = false): Vector3 {
  const { at, from } = portEnd((other ? held.other?.m.root.position : null) ?? spotOf(held));
  return new Vector3(at.x + from.x, at.y, at.z);
}

/** The point under the pointer at the depth z. */
function under(s: Scope, at: { nx: number; ny: number }, z: number): Vector3 {
  const { camera } = s.stage,
    eye = camera.position,
    way = new Vector3(at.nx, at.ny, 0.5).unproject(camera).sub(eye);
  return eye.clone().addScaledVector(way, (z - eye.z) / Math.min(-1e-6, way.z));
}

/** How far (0 to 1) the pointer is on its way across the screen from `from` to the port. */
function share(s: Scope, at: { nx: number; ny: number }, from: Vector3): number {
  const a = from.clone().project(s.stage.camera),
    b = lineUp(s).project(s.stage.camera),
    [dx, dy] = [b.x - a.x, b.y - a.y],
    k = ((at.nx - a.x) * dx + (at.ny - a.y) * dy) / Math.max(1e-6, dx * dx + dy * dy),
    u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
}

/** The front of the case at `x` (world), which the key stays in front of; nothing there: none. */
function frontAt({ held }: Scope, x: number): number {
  const over = machinesOf(held).filter(
    ({ root: { position: p } }) => x > p.x + CASE.x - OFF && (p.x === 0 || x < p.x + CASE.x + CASE.w + OFF),
  );
  return Math.max(-Infinity, ...over.map((m) => m.root.position.z + CASE_FRONT));
}

/** The place of a key held at `at`, taken from `from`; `desk`: the height of the desk's top. */
export function heldAt(
  s: Scope,
  at: { nx: number; ny: number },
  { from, desk }: { from: Vector3; desk: number },
): Vector3 {
  const z = from.z + (lineUp(s).z - from.z) * share(s, at, from),
    p = under(s, at, z),
    front = frontAt(s, p.x),
    clear = z < front + OFF ? under(s, at, front + OFF) : p;
  clear.y = Math.max(clear.y, desk + OVER);
  return clear;
}
