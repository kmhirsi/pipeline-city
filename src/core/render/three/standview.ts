// A `Stand` (stand.ts) for the objects of three: a thing put where it stands, its boxes in the room, and the camera as the thing's own points have it.
import { Matrix4, Quaternion, Vector3 } from 'three';
import type * as threeTypes from 'three';
import type { Stand } from './stand';

type Box3 = threeTypes.Box3;
type Object3D = threeTypes.Object3D;
type PerspectiveCamera = threeTypes.PerspectiveCamera;

const UP = new Vector3(0, 1, 0),
  ONE = new Vector3(1, 1, 1),
  AT = new Vector3(),
  TURN = new Quaternion(),
  WAY = new Matrix4();

/** `o` stands at `at`. */
export function putAt(o: Object3D, { x, y, z, turn }: Readonly<Stand>): void {
  o.position.set(x, y, z);
  o.rotation.set(0, turn, 0);
}

/** The way from a thing's own points to the room's. It is one matrix for all: use it at once. */
const wayOf = ({ x, y, z, turn }: Readonly<Stand>): Matrix4 =>
  WAY.compose(AT.set(x, y, z), TURN.setFromAxisAngle(UP, turn), ONE);

/** `box` of the thing's own space, in the room (turned, it takes in all of its corners). It is changed and given back. */
export const boxOut = (at: Readonly<Stand>, box: Box3): Box3 => box.applyMatrix4(wayOf(at));

/** `box` of the room, in the thing's own space. It is changed and given back. */
export const boxInto = (at: Readonly<Stand>, box: Box3): Box3 => box.applyMatrix4(wayOf(at).invert());

/** `near` is the camera `cam` as the thing at `at` has it: what it draws in its own points is seen from there. */
export function nearFrom(near: PerspectiveCamera, cam: PerspectiveCamera, at: Readonly<Stand>): void {
  near.copy(cam, false);
  near.position.applyMatrix4(wayOf(at).invert());
  near.quaternion.premultiply(TURN.setFromAxisAngle(UP, -at.turn));
  near.updateMatrixWorld(true);
}
