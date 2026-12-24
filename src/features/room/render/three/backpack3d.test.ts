// The backpack (backpack3d.ts): where it stands, what it costs to draw, and that its cloth can take the light.
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { backpack } from './backpack3d';
import { FLOOR_Y } from './roomplan';

/** The x of the drawer unit's west face (any: the pack is set against it). */
const PED = 5200;
/** The box the eye keeps out of round the pack (`eyeBlocks`, roomplan.ts): west of the unit, along the wall, up from the floor. */
const KEEP = { west: 5000, z0: 5000, z1: 11_000, up: 9200 };

const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;
/** A mesh's count of triangles. */
const triangles = (m: Mesh): number => (m.geometry.getIndex()?.count ?? 0) / 3;

describe('the backpack', () => {
  const pack = backpack(PED);
  pack.updateMatrixWorld(true);
  const meshes = pack.children.filter((o) => isMesh(o)),
    box = new Box3().setFromObject(pack, true);

  it('stands on the floor and touches the drawer unit, inside the box the eye keeps out of', () => {
    expect(box.min.y).toBeCloseTo(-FLOOR_Y, 0);
    expect(box.max.x).toBeCloseTo(PED - 20, 0);
    expect(box.min.x).toBeGreaterThanOrEqual(PED - KEEP.west);
    expect(box.min.z).toBeGreaterThanOrEqual(KEEP.z0);
    expect(box.max.z).toBeLessThanOrEqual(KEEP.z1);
    expect(box.max.y).toBeLessThanOrEqual(-FLOOR_Y + KEEP.up);
  });

  it('is a daypack in size: about 0.4 m tall, slumped, wider than it is deep', () => {
    const mm = box.getSize(new Vector3()).divideScalar(18.7);
    expect(mm.y).toBeGreaterThan(380);
    expect(mm.y).toBeLessThan(450);
    // (it is turned toward the room: along the wall is mostly its width, off the unit mostly its depth)
    expect(mm.z).toBeGreaterThan(mm.x);
  });

  it('is five draws and at most 6,000 triangles, each mesh casting and taking shadows', () => {
    expect(meshes).toHaveLength(5);
    let sum = 0;
    for (const m of meshes) {
      sum += triangles(m);
      expect([m.castShadow, m.receiveShadow]).toStrictEqual([true, true]);
    }
    expect(sum).toBeGreaterThan(2000);
    expect(sum).toBeLessThanOrEqual(6000);
  });

  it('has a unit normal and a place on the cloth at every point: a zero normal turns the frame black', () => {
    const n = new Vector3();
    for (const m of meshes) {
      const normal = m.geometry.getAttribute('normal'),
        uv = m.geometry.getAttribute('uv');
      expect(uv.count).toBe(normal.count);
      let worst = 0;
      for (let i = 0; i < normal.count; i++) {
        worst = Math.max(worst, Math.abs(n.fromBufferAttribute(normal, i).length() - 1));
      }
      expect(worst).toBeLessThan(1e-3);
    }
  });
});
