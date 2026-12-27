// The soft shadows where the keys of the heap touch the desk: one dark patch a key, weaker the higher the key lies over the wood.
import { BufferAttribute, Vector3 } from 'three';
import { SPECS, TIP } from '../usbkey/dims';
import type { Lay } from './heappose';
import type { BufferGeometry } from './types';

/** How far a patch reaches past the key (its blob fades out before its edge), its height over the wood, and the lift at which it is gone. */
const PAST = 1.42,
  LIFT = 5,
  GONE = 420,
  DARK = 0.95;

const v = new Vector3();

/** Lay the patches of `lying` into `g`: four corners a key, flat on the desk at `top`. */
export function shadeOf(g: BufferGeometry, lying: readonly Lay[], top: number): BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    index: number[] = [];
  for (const [i, { look, at }] of lying.entries()) {
    const { x0, y0, y1 } = SPECS[look.form].body,
      [mid, half] = [(x0 + TIP) / 2, ((TIP - x0) / 2) * PAST],
      wide = ((y1 - y0) / 2) * PAST * 1.25;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      v.set(mid + a * half, 0, b * wide)
        .applyQuaternion(at.q)
        .add(at.p);
      const over = Math.max(0, v.y - top - 60);
      pos.push(v.x, top + LIFT + i * 0.3, v.z);
      uv.push((a + 1) / 2, (b + 1) / 2);
      col.push(1, 1, 1, DARK * Math.max(0, 1 - over / GONE));
    }
    const f = i * 4;
    index.push(f, f + 2, f + 1, f, f + 3, f + 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.setIndex(index);
  if (lying.length > 0) {
    g.computeBoundingSphere();
  }
  return g;
}
