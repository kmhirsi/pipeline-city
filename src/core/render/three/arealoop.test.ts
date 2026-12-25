import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-unassigned-import -- the import patches ShaderChunk for its side effect; the test reads the result
import './arealoop';

describe("the area lights' loop", () => {
  const chunk = ShaderChunk.lights_fragment_begin,
    at = chunk.indexOf('NUM_RECT_AREA_LIGHTS; i ++');

  it('keeps the loop, and no longer unrolls it', () => {
    expect(at).toBeGreaterThan(0);
    expect(chunk.slice(at - 60, at)).not.toContain('unroll_loop_start');
    expect(chunk.slice(at, at + 300)).toContain('RE_Direct_RectArea(');
    expect(chunk.slice(at, at + 300)).not.toContain('unroll_loop_end');
  });

  it('leaves the other lights unrolled: their shadow maps need a constant index', () => {
    for (const n of ['NUM_POINT_LIGHTS', 'NUM_SPOT_LIGHTS', 'NUM_DIR_LIGHTS']) {
      expect(chunk).toMatch(new RegExp(`#pragma unroll_loop_start\\s+for \\( int i = 0; i < ${n}`, 'u'));
    }
    expect(chunk.split('unroll_loop_start')).toHaveLength(chunk.split('unroll_loop_end').length);
  });

  it('shades a point, spot or sun light, and reads its shadow, only where it reaches the pixel from the front', () => {
    // (a new three with another count of light kinds, or other words for the call, fails here)
    const gates = chunk.split('if ( directLight.visible ) {');
    expect(gates).toHaveLength(5);
    expect(chunk.split('RE_Direct( directLight,')).toHaveLength(5);
    for (const gate of gates.slice(1)) {
      const call = gate.indexOf('RE_Direct( directLight,');
      expect(gate.slice(0, call)).toMatch(/get(?:Point|Sun)?Shadow\(/u);
      expect(gate.slice(0, call)).toContain('if ( directLight.color != vec3( 0.0 ) )');
    }
    for (const before of gates.slice(0, -1)) {
      expect(before.slice(before.lastIndexOf('Info('))).toContain('dot( geometryNormal, directLight.direction )');
    }
  });

  it('works out what the area lights share once, before their loop, and skips a lamp that is out', () => {
    expect(chunk.indexOf('AREA_SURFACE( geometryNormal')).toBeLessThan(at);
    expect(chunk.slice(at, at + 300)).toContain('if ( rectAreaLight.color != vec3( 0.0 ) )');
    const physical = ShaderChunk.lights_physical_pars_fragment;
    expect(physical).toContain('#define AREA_SURFACE');
    expect(physical.split('void RE_Direct_RectArea_Physical')).toHaveLength(2);
    // (the patch took three's own function whole: the braces are in pairs, but for a function with two heads of three's, one for each `#ifdef`)
    expect(physical.split('{').length - physical.split('}').length).toBe(1);
  });

  it('reads the shadow maps at a named level, so the lookup may stand behind an `if`', () => {
    const lookups = ShaderChunk.shadowmap_pars_fragment.match(
      /texture\w*\( shadowMap, vec[34]\( (?:shadowCoord\.xy \+|direction)/gu,
    );
    expect(lookups?.length).toBeGreaterThan(5);
    expect(lookups?.filter((l) => l.startsWith('texture('))).toStrictEqual([]);
  });
});
