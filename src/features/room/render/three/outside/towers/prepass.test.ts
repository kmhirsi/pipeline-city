import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { DEPTH, depthMaterial, depthOf } from './prepass';
import { VERT_BEGIN, VERT_WIDEN } from './shaderLib';

describe('the depth of the buildings', () => {
  const deep = depthMaterial({ pixel: { value: 0.001 } });

  it('writes depth and no colour, from the very lines that shape the facade', () => {
    expect([deep.colorWrite, deep.depthWrite, deep.depthTest, deep.transparent]).toStrictEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(deep.vertexShader).toContain(VERT_WIDEN);
    expect(VERT_BEGIN).toContain(VERT_WIDEN);
  });

  it('draws before its mesh, with the same geometry, and casts no shadow of its own', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
      depth = depthOf(mesh, deep);
    expect(depth.name).toBe(DEPTH);
    expect(depth.geometry).toBe(mesh.geometry);
    expect(depth.renderOrder).toBeLessThan(mesh.renderOrder);
    expect(depth.castShadow).toBe(false);
  });
});
