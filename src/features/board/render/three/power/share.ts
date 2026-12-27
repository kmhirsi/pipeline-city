// How large a box is in the view: an overlay shows its words of detail by it (`view.ts`, `rack/lens/`).
import { Vector3 } from 'three';
import type * as threeTypes from 'three';

/**
 * The words of detail show while the thing takes more than `BIG` of the view's height, and go while it takes less than `SMALL`. The two differ so that a view that
 * rests between them does not flicker.
 */
export const BIG = 0.52,
  SMALL = 0.45;

/** The eight corners of a box; none of an empty one. */
export const cornersOf = (box: threeTypes.Box3): Vector3[] =>
  box.isEmpty()
    ? []
    : [0, 1, 2, 3, 4, 5, 6, 7].map(
        (i) => new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
      );

const P = new Vector3();

/** The share (0 to 1) of the view's height a box takes by its corners, projected, as much of it as is across the view. 1 when the eye is in or behind it. */
export function shareSeen(cam: threeTypes.PerspectiveCamera, corners: readonly Vector3[]): number {
  cam.updateMatrixWorld();
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  let lo = Infinity,
    hi = -Infinity,
    left = Infinity,
    right = -Infinity;
  for (const c of corners) {
    P.copy(c).applyMatrix4(cam.matrixWorldInverse);
    if (P.z > -cam.near) {
      return 1;
    }
    P.applyMatrix4(cam.projectionMatrix);
    lo = Math.min(lo, P.y);
    hi = Math.max(hi, P.y);
    left = Math.min(left, P.x);
    right = Math.max(right, P.x);
  }
  // (a box mostly out of the view, as in the wall's close view, takes what is in it: its words would pile up over the panels)
  const seen = right > left ? Math.max(0, Math.min(right, 1) - Math.max(left, -1)) / (right - left) : 1;
  return Math.max(0, ((hi - lo) / 2) * seen);
}
