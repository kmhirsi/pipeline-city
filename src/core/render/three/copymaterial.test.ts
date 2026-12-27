import { Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { ownMaterials } from './artfade';
import { copyMaterial } from './copymaterial';
import { paletteOf } from './palettematerial';

describe('a copy of a material', () => {
  it('keeps the patches of the shader and the defines', () => {
    const was = paletteOf(new MeshStandardMaterial());
    was.defines = { ...was.defines, ART: '' };
    const copy = copyMaterial(was);
    expect(copy).not.toBe(was);
    expect(copy.customProgramCacheKey()).toBe(was.customProgramCacheKey());
    expect(Object.hasOwn(copy, 'onBeforeCompile')).toBe(true);
    expect(copy.defines).toStrictEqual(was.defines);
  });

  it('is what a part gets for its own: its copper stays copper under an overlay', () => {
    const was = paletteOf(new MeshStandardMaterial()),
      part = new Group(),
      mesh = new Mesh(undefined, was);
    part.add(mesh);
    ownMaterials(part);
    expect(mesh.material).not.toBe(was);
    expect(mesh.material.customProgramCacheKey()).toBe(was.customProgramCacheKey());
  });
});
