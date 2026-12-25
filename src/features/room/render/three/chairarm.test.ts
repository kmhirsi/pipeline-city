// The chair's armrests (chairarm.ts): that each surface faces out, that they keep clear of the seat and inside the reach the room plans for
// (roomplan.test.ts), and what they cost.
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { mat } from '@/core/render/three/materials';
import { armrests } from './chairarm';
import { MM } from './chairkit';

const frame = { black: mat(0x1d_1e_22), steel: mat(0xb9_ba_bf) };
const meshes = armrests(frame);
/** The mesh at `k`, or an empty one. */
const at = (k: number): Mesh => meshes[k] ?? new Mesh();
/** A mesh's box in millimetres. */
const boxOf = (m: Mesh): Box3 => {
  m.updateMatrixWorld(true);
  const b = new Box3().setFromObject(m, true);
  return new Box3(b.min.divideScalar(MM), b.max.divideScalar(MM));
};
/** The corners of a mesh's triangles, in order, as indices into its positions. */
const corners = (m: Mesh): number[] => {
  const idx = m.geometry.getIndex(),
    n = idx?.count ?? m.geometry.getAttribute('position').count;
  return Array.from({ length: n }, (_, i) => idx?.getX(i) ?? i);
};
/** Six times the volume a mesh's faces hold, from its box's middle: above 0 when they face out. */
const volume = (m: Mesh): number => {
  const p = m.geometry.getAttribute('position'),
    mid = boxOf(m).getCenter(new Vector3()).multiplyScalar(MM),
    v = (i: number): Vector3 => new Vector3().fromBufferAttribute(p, i).sub(mid),
    c = corners(m);
  let vol = 0;
  for (let i = 0; i + 2 < c.length; i += 3) {
    vol += v(c[i] ?? 0).dot(v(c[i + 1] ?? 0).cross(v(c[i + 2] ?? 0)));
  }
  return vol;
};
/** How many of a mesh's points sit beside the seat pad and over the shell (465 to 560 mm high) within 250 mm of the middle. */
const inSeat = (m: Mesh): number => {
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => [p.getX(i) / MM, p.getY(i) / MM] as const).filter(
    ([x, y]) => y > 465 && y < 560 && Math.abs(x) <= 250,
  ).length;
};

describe('the armrests', () => {
  it('are two of three meshes each: the strap with its sleeve and post, the button and the pad', () => {
    expect(meshes).toHaveLength(6);
    expect(meshes.filter((m) => m.material === frame.steel)).toHaveLength(2);
  });

  it.each([0, 2, 3, 5])('face out: mesh %i winds its faces so that they hold a volume', (k) => {
    expect(volume(at(k))).toBeGreaterThan(0);
  });

  it('keep clear of the seat pad, and inside the reach the room plans for (304 mm across, 125 mm forward)', () => {
    const all = new Box3();
    for (const m of meshes) {
      all.union(boxOf(m));
    }
    expect(all.max.x).toBeLessThanOrEqual(304);
    expect(all.min.z).toBeGreaterThanOrEqual(-125);
    // (the seat pad: 245 mm half wide at most, its top under 550 mm; the shell under it from 445 mm)
    expect(meshes.map((m) => inSeat(m))).toStrictEqual([0, 0, 0, 0, 0, 0]);
    const pad = boxOf(at(2));
    expect(pad.min.y).toBeGreaterThan(650);
    // (the post ends inside the pad)
    expect(boxOf(at(0)).max.y).toBeLessThan(pad.max.y);
  });

  it('cost at most 1,400 triangles', () => {
    const sum = meshes.reduce((n, m) => n + corners(m).length / 3, 0);
    expect(sum).toBeLessThanOrEqual(1400);
  });
});
