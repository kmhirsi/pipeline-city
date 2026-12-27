// Where a key of the heap stands in the room (3D), from how it rests on the desk (`usbkey/heaprest.ts`).
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Rest } from '../usbkey/heaprest';
import type { KeyLook } from '../usbkey/kinds';

/** A key's origin and turn. */
export interface Pose {
  p: Vector3;
  q: Quaternion;
}

/** A key that lies on the heap: where it stands now (`at`), and where it comes to rest (it settles as a key under it goes). */
export interface Lay {
  id: number;
  look: KeyLook;
  at: Pose;
  rest: Pose;
}

/** The pose of a key at rest on the desk, whose top is at the height `top`. */
export function poseOf({ x, z, a, y, p, r }: Rest, top: number): Pose {
  const [c, s] = [Math.cos(a), Math.sin(a)],
    along = new Vector3(c, p, s).normalize(),
    up = new Vector3(-s, r, c).cross(along).normalize(),
    side = along.clone().cross(up);
  return {
    p: new Vector3(x, top + y, z),
    q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(along, up, side)),
  };
}
