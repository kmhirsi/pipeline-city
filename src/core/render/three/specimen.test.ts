import { BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { specimens } from './specimen';

describe('a specimen', () => {
  it('stands for each look once, with the inputs of the geometry and one vertex', () => {
    const steel = new MeshStandardMaterial(),
      root = new Group();
    const tinted = new BoxGeometry(9, 9, 9);
    tinted.setAttribute('color', new BufferAttribute(new Float32Array(24 * 4), 4));
    root.add(
      new Mesh(new BoxGeometry(1, 1, 1), steel),
      new Mesh(new BoxGeometry(2, 3, 4), steel),
      new Mesh(tinted, steel),
    );
    const made = specimens(root);
    expect(made).toHaveLength(2);
    expect(made.map((m) => m.material)).toStrictEqual([steel, steel]);
    expect(made.map((m) => Object.keys(m.geometry.attributes))).toStrictEqual([
      ['position', 'normal', 'uv'],
      ['position', 'normal', 'uv', 'color'],
    ]);
    expect(made[1]?.geometry.getAttribute('color')).toMatchObject({ itemSize: 4, count: 1 });
  });

  it('keeps the copies apart from the single mesh, and the shadows it takes', () => {
    const steel = new MeshStandardMaterial(),
      g = new BoxGeometry(1, 1, 1),
      root = new Group(),
      shaded = new Mesh(g, steel);
    shaded.receiveShadow = true;
    root.add(new Mesh(g, steel), new InstancedMesh(g, steel, 40), shaded);
    const made = specimens(root);
    expect(made.map((m) => m instanceof InstancedMesh)).toStrictEqual([false, true, false]);
    expect(made.map((m) => m.receiveShadow)).toStrictEqual([false, false, true]);
  });
});
