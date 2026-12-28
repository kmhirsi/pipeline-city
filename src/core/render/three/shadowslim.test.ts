import { DirectionalLight, PointLight, RedFormat, WebGLCubeRenderTarget, WebGLRenderTarget } from 'three';
import { describe, expect, it } from 'vitest';
import { slimMap } from './shadowslim';

describe('a shadow map with the small colour buffer', () => {
  it("is of its light's size, one byte a texel, with the depth the materials read", () => {
    const l = new DirectionalLight();
    l.shadow.mapSize.set(512, 256);
    const map = slimMap(l, l.shadow);
    expect(map).toBeInstanceOf(WebGLRenderTarget);
    expect([map.width, map.height]).toStrictEqual([512, 256]);
    expect(map.texture.format).toBe(RedFormat);
    expect(map.depthTexture?.compareFunction).not.toBeNull();
  });

  it("is a cube for a point light, as three's", () => {
    const l = new PointLight();
    l.shadow.mapSize.set(128, 128);
    const map = slimMap(l, l.shadow);
    expect(map).toBeInstanceOf(WebGLCubeRenderTarget);
    expect(map.texture.format).toBe(RedFormat);
    expect(map.depthTexture).not.toBeNull();
  });
});
