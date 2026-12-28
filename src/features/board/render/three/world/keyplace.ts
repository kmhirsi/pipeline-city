// Where a key in the hand is (keygrip.ts): it comes to the port's depth as the pointer comes near the port, in front of the cases and never in one.
import { Vector3 } from 'three';
import type { V3 } from '@/core/render/three/rope';
import { HOME, into, outOf, turned } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { CASE } from '@/features/board/render/layout/layout';
import { portEnd } from '@/features/room/render/three/room3d/portkey';
import { CASE_FRONT } from '@/features/room/render/three/roomplan';
import { machinesOf, spotOf } from './pcs';
import type { Scope } from './world';

type Stand = standTypes.Stand;

/** How far a key keeps off a case, and how high it is carried over the desk at least. */
const OFF = 600,
  OVER = 300;

/** Where a key lines up with the port of the PC in focus, or of the `other` one. */
export function lineUp({ held }: Scope, other = false): Vector3 {
  const { at, from } = portEnd((other ? held.other?.m.spot.at : null) ?? spotOf(held));
  return new Vector3(at.x + from.x, at.y, at.z + from.z);
}

/** The pointer on the screen, and the frame in which the key moves (its depth is a z there): the PC's in focus, or the room's while the eye does not look at its front. */
interface Hold {
  nx: number;
  ny: number;
  frame: Readonly<Stand>;
}

const AHEAD = new Vector3(),
  listed = ({ x, y, z }: Vector3): V3 => [x, y, z];

/** The frame of a key in the hand now. */
function frameNow({ held, stage }: Scope): Readonly<Stand> {
  const spot = spotOf(held);
  return spot.turn !== 0 && turned(listed(stage.camera.getWorldDirection(AHEAD)), -spot.turn)[2] > -0.3 ? HOME : spot;
}

/** The depth of a point of the room in the frame. */
const depthOf = (frame: Readonly<Stand>, p: Vector3): number => into(frame, listed(p))[2];

/** The point under the pointer at the depth `z` of the frame. */
function under(s: Scope, { nx, ny, frame }: Hold, z: number): Vector3 {
  const { camera } = s.stage,
    eye = camera.position,
    way = new Vector3(nx, ny, 0.5).unproject(camera).sub(eye),
    own = turned(listed(way), -frame.turn);
  return eye.clone().addScaledVector(way, (z - depthOf(frame, eye)) / Math.min(-1e-6, own[2]));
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

/** The front of the case that the point `p` is before (a depth of the frame), which the key stays in front of; nothing there: none. */
function frontAt({ held }: Scope, frame: Readonly<Stand>, p: Vector3): number {
  const over = machinesOf(held).filter(({ spot: { id, at } }) => {
    const [x] = into(at, listed(p));
    return at.turn === frame.turn && x > CASE.x - OFF && (id === 'desk' || x < CASE.x + CASE.w + OFF);
  });
  return Math.max(-Infinity, ...over.map(({ spot: { at } }) => into(frame, outOf(at, [0, 0, CASE_FRONT]))[2]));
}

/** The place of a key held at `at`, taken from `from`; `desk`: the height of the desk's top. */
export function heldAt(
  s: Scope,
  at: { nx: number; ny: number },
  { from, desk }: { from: Vector3; desk: number },
): Vector3 {
  const frame = frameNow(s),
    hold = { ...at, frame },
    z0 = depthOf(frame, from),
    // (its port is out of the picture while the eye looks another way: the key keeps its depth)
    way = frame.turn === spotOf(s.held).turn ? share(s, at, from) : 0,
    z = z0 + (depthOf(frame, lineUp(s)) - z0) * way,
    p = under(s, hold, z),
    front = frontAt(s, frame, p),
    clear = z < front + OFF ? under(s, hold, front + OFF) : p;
  clear.y = Math.max(clear.y, desk + OVER);
  return clear;
}
