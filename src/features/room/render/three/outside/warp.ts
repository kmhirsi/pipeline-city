// A finished picture of the city seen from an eye that has moved on a little (`cityflow.ts`). The picture keeps its depth, so each screen pixel
// finds the point of the city it shows, and where the picture has it: a turn of the eye is exact, a step to the side moves the near towers
// over the far ones as it should. Only a strip a pixel or so wide, behind an edge the picture did not see past, takes what lies behind it.
import { Matrix4, Vector4 } from 'three';
import type * as threeTypes from 'three';

/** A finished picture: from where it was drawn, and what its target holds. */
export interface Plate {
  /** From the city's metres to the picture (its camera's projection and view). */
  clip: Matrix4;
  near: number;
  far: number;
  /** The room camera's projection and view it was drawn for. */
  eye: Matrix4;
  /** The frame it was drawn for (its size and samples). */
  frame: string;
  /** The target holds the picture's depth. */
  deep: boolean;
}

/** From the world to a camera's picture: its projection and view. */
export const seenBy = (c: threeTypes.PerspectiveCamera): Matrix4 =>
  new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);

/** Nothing out there is nearer to the glass than this (m): the most a step of the eye moves a point is this one's. */
const NEAREST = 20;

/**
 * From the frame to the picture. `now`: the city's camera at this frame's eye, not cropped. Takes `(x, y, 1, s)`: a place in the frame (-1 to
 * 1) and one over the depth of a point there (per m; 0: endlessly far); gives the point's place in the picture's clip space, over that depth.
 */
export function warpOf(plate: Plate, now: threeTypes.PerspectiveCamera, out = new Matrix4()): Matrix4 {
  const p = now.projectionMatrix.elements;
  out.set(1 / p[0], 0, p[8] / p[0], 0, 0, 1 / p[5], p[9] / p[5], 0, 0, 0, -1, 0, 0, 0, 0, 1);
  return out.premultiply(now.matrixWorld).premultiply(plate.clip);
}

/** A part of the frame: its corners (-1 to 1). */
export interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Does the picture hold all that shows through this part of the frame, near or far, but for `slack` (a share of the picture's half side) past
 * its edge?
 */
export function covers(warp: Matrix4, { x0, y0, x1, y1 }: Part, slack: number): boolean {
  const v = new Vector4();
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const s of [0, 1 / NEAREST]) {
        v.set(x, y, 1, s).applyMatrix4(warp);
        if (v.w <= 0 || Math.abs(v.x) > v.w * (1 + slack) || Math.abs(v.y) > v.w * (1 + slack)) {
          return false;
        }
      }
    }
  }
  return true;
}

/** The steps of the search from the nearest point to the farthest. A step of the eye in one picture's time moves a near tower a few texels. */
const STEPS = 8;

/**
 * `plateAt(p)`: where the picture (0 to 1 each way) has what shows at `p` of the frame (-1 to 1). It walks along the points that could show
 * there, from the nearest on, to the first that the picture's depth has; with none (the picture did not see past an edge), the farthest
 * thing it met.
 */
export const WARP_FN = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 warp;
uniform vec3 depthK;
uniform vec2 fit;
const float S_NEAR = ${(1 / NEAREST).toFixed(4)}, S_STEP = S_NEAR / ${STEPS}.0;
vec2 plateOf(vec4 a, vec4 b, float s) {
  vec4 q = a + b * s;
  return q.xy / q.w * 0.5 + 0.5;
}
/** One over the depth (from this frame's eye) of what the picture has at u. */
float nearAt(vec4 a, vec4 b, vec2 u) {
  float w = depthK.x / (depthK.y - texture2D(tDepth, u * fit).r * depthK.z);
  return a.w / max(w - b.w, 1e-3);
}
vec2 plateAt(vec2 p) {
  vec4 a = warp * vec4(p, 1.0, 0.0), b = warp[3];
  float back = S_NEAR;
  for (int i = 0; i <= ${STEPS}; i++) {
    float s = S_NEAR - float(i) * S_STEP, at = nearAt(a, b, plateOf(a, b, s));
    if (at >= s && at <= s + 2.0 * S_STEP) {
      at = nearAt(a, b, plateOf(a, b, min(at, s + S_STEP)));
      return plateOf(a, b, clamp(at, s, s + S_STEP));
    }
    back = min(back, max(at, 0.0));
  }
  return plateOf(a, b, back);
}`;

/** The depth's uniform (`depthK`): the picture's distance is `x / (y - depth * z)`. */
export const depthOfPlate = ({ near, far }: Pick<Plate, 'near' | 'far'>): [number, number, number] => [
  near * far,
  far,
  far - near,
];
