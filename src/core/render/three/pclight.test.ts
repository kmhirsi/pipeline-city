import { describe, expect, it } from 'vitest';
import { Box3, Color, ShaderChunk, ShaderLib, UniformsUtils, Vector3 } from 'three';
// oxlint-disable-next-line import/no-unassigned-import -- the import patches ShaderChunk for its side effect; the test reads the result
import './arealoop';
import { PCS, SIDES, lightPcs, packLight } from './pclight';

/** As the shader unpacks it. */
const open = (v: number): number[] =>
  [v & 511, (v >>> 9) & 511, (v >>> 18) & 511].map((part) => part * 2 ** ((v >>> 27) - 24));
/** What a material holds for a uniform: three clones the kind's uniforms for each. */
const held = (name: string): unknown => {
  const uniforms: Record<string, { value: unknown }> = UniformsUtils.clone(ShaderLib.physical.uniforms);
  return uniforms[name]?.value;
};
const box = new Box3(new Vector3(1, 2, 3), new Vector3(4, 5, 6)),
  light = Uint32Array.from({ length: SIDES }, (_, i) => i + 1);

describe('the light of the PCs at the walls', () => {
  it('packs a colour to less than half a percent of its brightest part', () => {
    for (const c of [new Color(1, 0.5, 0.25), new Color(300, 2, 0), new Color(0.001, 0.002, 0.0005)]) {
      const top = Math.max(c.r, c.g, c.b),
        [r = 0, g = 0, b = 0] = open(packLight(c));
      expect(Math.max(Math.abs(r - c.r), Math.abs(g - c.g), Math.abs(b - c.b)) / top).toBeLessThan(0.005);
    }
    expect(packLight(new Color(0, 0, 0))).toBe(0);
  });

  it('is one for every material, and none of a PC that is not there', () => {
    const [count, boxes, lights] = ['uPcCount', 'uPcBox', 'uPcLight'].map((name) => held(name));
    lightPcs([{ box, light }]);
    expect(count).toStrictEqual(new Float32Array([1, 0, 0, 0]));
    expect(boxes).toHaveProperty('4', 4);
    expect(lights).toHaveProperty(String(SIDES - 1), SIDES);
    lightPcs(Array.from({ length: PCS + 2 }, () => ({ box, light })));
    expect(count).toHaveProperty('0', PCS);
    lightPcs([]);
    expect(count).toHaveProperty('0', 0);
  });

  it("stands after the probe's light and at the stand-in of the window, on no surface that has its own", () => {
    const maps = ShaderChunk.lights_fragment_maps,
      at = maps.indexOf('iblIrradiance = pcLight(');
    expect(at).toBeGreaterThan(maps.indexOf('getIBLIrradiance( geometryNormal )'));
    expect(maps.lastIndexOf('! defined( USE_LIGHTMAP ) && ! defined( GRID_LIT )', at)).toBeGreaterThan(0);
    expect(ShaderChunk.lights_fragment_begin).toContain('pcHere >= 0 && abs( spotLight.decay - 0.800 )');
  });
});
