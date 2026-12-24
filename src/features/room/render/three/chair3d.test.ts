// The desk chair (chair3d.ts): that it stands on the floor at a task chair's size, its stuffs (the room merges its still parts by them,
// and the light's bake finds the merged meshes), and what it costs to draw.
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { deskChair } from './chair3d';
import { MM } from './chairkit';
import { FLOOR_Y } from './roomplan';

const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;
/** A mesh's count of triangles. */
const triangles = (m: Mesh): number => (m.geometry.getIndex()?.count ?? m.geometry.getAttribute('position').count) / 3;

describe('the desk chair', () => {
  const root = deskChair([0, 0], 0),
    // (the chair is the root's first child; its shadow on the floor is the other)
    chair = root.children[0] ?? root;
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  chair.traverse((o) => {
    if (isMesh(o)) {
      meshes.push(o);
    }
  });
  const box = new Box3().setFromObject(chair, true);

  it('stands on the floor, its back up to about 1.06 m', () => {
    // (a castor's wheel has sides: its lowest point is a hair off the floor)
    expect(Math.abs(box.min.y + FLOOR_Y)).toBeLessThan(10);
    const tall = box.getSize(new Vector3()).y / MM;
    expect(tall).toBeGreaterThan(1040);
    expect(tall).toBeLessThan(1090);
  });

  it('is four stuffs, so four merged meshes in the room: the black frame, the steel, the cloth of the seat and of the back', () => {
    expect(new Set(meshes.map((m) => m.material)).size).toBe(4);
  });

  it('costs at most 15,500 triangles, each mesh casting and taking shadows', () => {
    let sum = 0;
    for (const m of meshes) {
      sum += triangles(m);
      expect([m.castShadow, m.receiveShadow]).toStrictEqual([true, true]);
    }
    expect(sum).toBeGreaterThan(8000);
    expect(sum).toBeLessThanOrEqual(15_500);
  });
});
