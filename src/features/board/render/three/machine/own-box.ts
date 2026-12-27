// Boxes in the machine's own space. The cables, the air and the lenses work there, wherever the machine stands in the room.
import { Box3, Matrix4 } from 'three';
import type { Object3D } from './types';

const BACK = new Matrix4();

/** The box round `o` and what is under it, in the space of `root` (the machine's root, or what holds a part built off it). */
export function ownBox(root: Object3D, o: Object3D): Box3 {
  o.updateWorldMatrix(true, true);
  root.updateWorldMatrix(true, false);
  const box = new Box3().setFromObject(o);
  return box.isEmpty() ? box : box.applyMatrix4(BACK.copy(root.matrixWorld).invert());
}
