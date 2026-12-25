import { Color, Matrix4, ShaderChunk, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHT_BLOCKS, fillBlock, inBlocks, std140 } from './lightblocks';

const blockOf = (name: string) => {
  const b = LIGHT_BLOCKS.get(name);
  if (!b) {
    throw new Error(`no block ${name}`);
  }
  return b;
};

/** What stays: the light probes' numbers, and a sun light's cascades, whose count is a product (the game has neither). */
const KEPT = new Set<string | undefined>(['lightProbe', 'sunShadowMatrix', 'sunShadowCascade']);

describe('the lights in uniform buffers', () => {
  it('leaves no array of lights or shadow matrices in the programs own uniforms', () => {
    for (const chunk of [
      ShaderChunk.lights_pars_begin,
      ShaderChunk.shadowmap_pars_fragment,
      ShaderChunk.shadowmap_pars_vertex,
    ]) {
      const left = [...chunk.matchAll(/^\s*uniform (?!sampler)\w+ (?<name>\w+)\[/gmu)].map((m) => m.groups?.['name']);
      expect(left.filter((n) => !KEPT.has(n))).toStrictEqual([]);
    }
  });

  it('keeps the struct before its block, and what stands between', () => {
    expect(inBlocks('struct A {\n\t\tfloat x;\n\t};\n\n\t// more\n\tuniform A as[ N ];')).toMatch(
      /^struct A \{\n\t\tfloat x;\n\t\};\n\n\t\/\/ more\n\tlayout\( std140 \) uniform Block_as \{ A as\[ N \]; \};$/u,
    );
    LIGHT_BLOCKS.delete('as');
  });

  it('gives each block a binding point of its own, and none the default one', () => {
    const points = [...LIGHT_BLOCKS.values()].map((b) => b.point);
    expect(new Set(points).size).toBe(points.length);
    expect(points).not.toContain(0);
  });

  it('places fields as std140 does', () => {
    const { fields, stride } = std140('float a; vec2 b; vec3 c; float d; float e;');
    expect(fields.map((f) => [f.name, f.at])).toStrictEqual([
      ['a', 0],
      ['b', 2],
      ['c', 4],
      ['d', 7],
      ['e', 8],
    ]);
    expect(stride).toBe(12);
    expect(() => std140('mat4 m;')).toThrow('light blocks');
  });

  it('reads a spot light and its shadow from three as the shader does', () => {
    expect(blockOf('spotLights').fields.map((f) => `${f.name}@${f.at}`)).toStrictEqual([
      'position@0',
      'direction@4',
      'color@8',
      'distance@11',
      'decay@12',
      'coneCos@13',
      'penumbraCos@14',
    ]);
    expect(blockOf('spotLights').stride).toBe(16);
    expect(blockOf('spotLightShadows').fields.map((f) => f.name)).toStrictEqual([
      'shadowIntensity',
      'shadowBias',
      'shadowNormalBias',
      'shadowRadius',
      'shadowMapSize',
    ]);
  });

  it('writes numbers, vectors, colours and matrices, and says if one changed', () => {
    const block = { ...std140('vec3 p; float d; vec2 s; vec3 c;'), point: 1 },
      light = { p: new Vector3(1, 2, 3), d: 4, s: new Vector2(5, 6), c: new Color(0.5, 0.25, 1) },
      to = new Float32Array(24);
    expect(fillBlock(block, [light, light], to)).toBe(true);
    expect(to.slice(12)).toStrictEqual(new Float32Array([1, 2, 3, 4, 5, 6, 0, 0, 0.5, 0.25, 1, 0]));
    expect(fillBlock(block, [light, light], to)).toBe(false);
    light.c.b = 0;
    expect(fillBlock(block, [light, light], to)).toBe(true);
    const m = new Float32Array(16);
    expect(fillBlock({ fields: [], stride: 16, point: 1 }, [new Matrix4().makeScale(2, 3, 4)], m)).toBe(true);
    expect([m[0], m[5], m[10], m[15]]).toStrictEqual([2, 3, 4, 1]);
    expect(() => fillBlock(block, [{ p: light.p }], to)).toThrow('light blocks');
  });
});
