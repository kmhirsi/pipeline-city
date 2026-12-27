import { describe, expect, it } from 'vitest';
import { Box3, Mesh } from 'three';
import type * as threeTypes from 'three';
import { CASE, CASE_IN } from '@/features/board/render/layout/layout';
import { BOARD_Z, CASE_FRONT, CEIL_Y, DOWNLIGHT } from '../roomplan';
import { downlight } from './lamps';

const isMesh = (o: threeTypes.Object3D): o is threeTypes.Mesh => o instanceof Mesh;
/** The vertices of all meshes under `root`. */
const vertsUnder = (root: threeTypes.Object3D): number => {
  let n = 0;
  root.traverse((o) => {
    if (isMesh(o)) {
      n += o.geometry.getAttribute('position').count;
    }
  });
  return n;
};

describe('the downlight', () => {
  it('is a small flush disc on the ceiling, with no stem', () => {
    const { root } = downlight(),
      box = new Box3().setFromObject(root);
    expect(box.max.y).toBeCloseTo(-CEIL_Y);
    expect(box.max.y - box.min.y).toBeLessThan(150);
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(2 * DOWNLIGHT.r + 1);
    expect(vertsUnder(root)).toBeLessThan(400);
  });

  it("reaches the lower two thirds of the case's inside past its top's front edge", () => {
    const { position } = downlight().light,
      top = -CASE.y,
      drop = (position.y - top) / (position.z - CASE_FRONT),
      shade = top - drop * (CASE_FRONT - BOARD_Z);
    expect(-CASE_IN.y - shade).toBeLessThan(CASE_IN.h * 0.34);
    // (west of the side panel's hinge: the open panel stands on the east side)
    expect(position.x).toBeLessThan(CASE.x + CASE.w);
  });
});
