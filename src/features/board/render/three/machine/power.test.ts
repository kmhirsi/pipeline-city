// The power lens's own copies of a part's materials (`power.ts`).
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { tag } from '@/core/render/three/pick';
import { splitPart } from './power';

describe('the material a part draws with under the power lens', () => {
  it('is a copy that draws with the same program: the defines and the shader patch come along', () => {
    const src = new MeshStandardMaterial();
    src.defines = { ...src.defines, DECODED: '' };
    src.customProgramCacheKey = () => 'patched';
    const mesh = new Mesh(new BoxGeometry(), src),
      root = new Group().add(tag(new Group().add(mesh), 'dev1'));
    splitPart({ powerSkins: new Map(), powerWas: new Map() }, 'dev1', root);
    const copy = mesh.material;
    expect(copy).not.toBe(src);
    expect(copy.defines).toStrictEqual(src.defines);
    expect(copy.customProgramCacheKey()).toBe('patched');
  });
});
