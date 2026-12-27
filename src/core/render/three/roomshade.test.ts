import { ShaderChunk, ShaderLib, UniformsUtils } from 'three';
import { describe, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-unassigned-import -- the import patches ShaderChunk for its side effect; the test reads the result
import './arealoop';
import { shadeByDesk, standInStrip } from './roomshade';

const KINDS = ['lambert', 'phong', 'toon', 'standard', 'physical'];

/** What two materials of a kind hold for a uniform: three clones the kind's uniforms for each. */
const copies = (name: string): unknown[] =>
  KINDS.flatMap((kind) =>
    [1, 2].map((): unknown => {
      const uniforms: Record<string, { value: unknown }> = UniformsUtils.clone(ShaderLib[kind]?.uniforms ?? {});
      return uniforms[name]?.value;
    }),
  );
/** The part of the light loop from a kind of light's shadow lookup on. */
const LOOPS = ShaderChunk.lights_fragment_begin.split('#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_');
const loopOf = (kind: string): string => LOOPS.find((l) => l.startsWith(`${kind}_LIGHT_SHADOWS`)) ?? '';

describe('the shade of the room for a light with no shadow map', () => {
  it('stands in the other branch of each shadow lookup of a lamp', () => {
    for (const kind of ['POINT', 'SPOT']) {
      const light = kind.toLowerCase();
      expect(loopOf(kind)).toMatch(
        new RegExp(`Shadow\\([^;]+;\\s+#else\\s+if [^\\n]+roomShade\\( geometryPosition, ${light}Light\\.`, 'u'),
      );
    }
    // (the case's own two lights have no fall-off: they stay as they are)
    expect(loopOf('POINT')).toContain('receiveShadow && pointLight.decay > 0.0');
  });

  it('takes one desk for every material, also one made before the desk was set', () => {
    const before = copies('uDeskFlat');
    shadeByDesk({ x0: -5, x1: 7, lo: 0, hi: 12, y: -3 });
    for (const v of [...before, ...copies('uDeskFlat')]) {
      expect(v).toStrictEqual(new Float32Array([-5, 7, 0, 12]));
    }
  });

  it("lights what has no light map by the desk's strip", () => {
    const at = ShaderChunk.lights_fragment_begin.indexOf('deskStrip( geometryPosition');
    expect(ShaderChunk.lights_fragment_begin.lastIndexOf('! defined( USE_LIGHTMAP )', at)).toBeGreaterThan(0);
    standInStrip({ x0: 1, x1: 2, y: 3, z: 4 }, { r: 0.25, g: 0.5, b: 1 });
    expect(copies('uDeskStripColour')[0]).toStrictEqual(new Float32Array([0.25, 0.5, 1]));
  });
});
