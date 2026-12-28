import { BoxGeometry, BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { sameShapes } from './sameshape';

/** A part with one merged mesh (`_pc`: the palette merge's colour), a box `w` wide with a lower level of `low`. */
function part(w: number, { low = 1, tone = 0.5 } = {}): Mesh<BoxGeometry> {
  const g = new BoxGeometry(w, 1, 1),
    { count } = g.getAttribute('position');
  g.setAttribute('_pc', new BufferAttribute(new Float32Array(3 * count).fill(tone), 3));
  g.userData['low'] = new BoxGeometry(low, 1, 1);
  const mesh = new Mesh(g, new MeshStandardMaterial());
  sameShapes(new Group().add(mesh));
  return mesh;
}

describe('one geometry for the same merged part', () => {
  it('is taken by the parts with the same bytes, and by no other', () => {
    const a = part(2);
    expect(part(2).geometry).toBe(a.geometry);
    expect(part(3).geometry).not.toBe(a.geometry);
    expect(part(2, { tone: 0.6 }).geometry, 'another colour').not.toBe(a.geometry);
    expect(part(2, { low: 1.5 }).geometry, 'another lower level').not.toBe(a.geometry);
    expect(part(2).geometry).toBe(a.geometry);
  });

  it('leaves a mesh that no merge made', () => {
    const a = new Mesh(new BoxGeometry(1, 1, 1)),
      b = new Mesh(new BoxGeometry(1, 1, 1));
    sameShapes(new Group().add(a, b));
    expect(a.geometry).not.toBe(b.geometry);
  });
});
