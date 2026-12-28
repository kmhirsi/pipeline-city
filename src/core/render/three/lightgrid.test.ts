import { assert, describe, expect, it } from 'vitest';
import { Color, DataUtils, MeshStandardMaterial, ShaderLib } from 'three';
import type * as threeTypes from 'three';
import { GRID_SIDES, LightGrid, ROOM_GRID, gridLit, roomGrid } from './lightgrid';

const cells = 2 * GRID_SIDES,
  /** Two groups at two points: the first gives red 1, the second green 2 at each. */
  halves = Uint16Array.from({ length: 2 * cells * 3 }, (_, i) =>
    DataUtils.toHalfFloat(i < 3 * cells ? Number(i % 3 === 0) : 2 * Number(i % 3 === 1)),
  ),
  plan = {
    file: 'grid.bin',
    size: [2, 1, 1],
    from: [10, 20, 30],
    step: [100, 50, 25],
    groups: ['desk', 'sky'],
  } satisfies ConstructorParameters<typeof LightGrid>[0],
  /** The desk lamp was baked at 4. */
  groups: ConstructorParameters<typeof LightGrid>[2] = [
    { id: 'desk', kind: 'lamp', file: 'desk.png', scale: 1, lead: 4 },
    { id: 'sky', kind: 'sky', file: 'sky.png', scale: 1 },
  ];

const isCompileParams = (x: unknown): x is threeTypes.WebGLProgramParametersWithUniforms =>
  typeof x === 'object' && x !== null && 'vertexShader' in x && 'fragmentShader' in x && 'uniforms' in x;
/** A renderer as far as the patch reaches into one: it reads nothing of it. */
const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer => typeof x === 'object' && x !== null;

const texel = (): number[] => {
  const data = ROOM_GRID.map.value?.image.data ?? [];
  return [0, 1, 2].map((c) => DataUtils.fromHalfFloat(Number(data[c])));
};

describe('the light grid', () => {
  it('sums the groups at their levels, a lamp by its level over the one baked', () => {
    const grid = new LightGrid(plan, halves, groups);
    grid.use();
    expect(ROOM_GRID.on.value).toBe(1);
    expect(ROOM_GRID.per.value.toArray()).toStrictEqual([0.01, 0.02, 0.04]);
    grid.mix(
      new Map<string, number | threeTypes.Color>([
        ['desk', 2],
        ['sky', new Color(1, 0.5, 1)],
      ]),
    );
    expect(texel()).toStrictEqual([0.5, 1, 0]);
    grid.mix(new Map([['desk', 8]]));
    expect(texel()).toStrictEqual([2, 0, 0]);
    // (the page reads the same between the two points)
    expect(roomGrid()?.side({ x: 60, y: 20, z: 30 }, 5, new Color()).toArray()).toStrictEqual([2, 0, 0]);
    grid.dispose();
    expect(ROOM_GRID.on.value).toBe(0);
    expect(roomGrid()).toBeNull();
  });

  it("takes the place of the probe's light in a material, and keeps the patch it already has", () => {
    const m = new MeshStandardMaterial();
    let ran = false;
    m.onBeforeCompile = () => {
      ran = true;
    };
    m.customProgramCacheKey = () => 'own';
    gridLit(m);
    const sh = {
        uniforms: {},
        fragmentShader: ShaderLib.physical.fragmentShader,
        vertexShader: ShaderLib.physical.vertexShader,
      },
      renderer = {};
    assert(isCompileParams(sh));
    assert(isRenderer(renderer));
    m.onBeforeCompile(sh, renderer);
    expect(ran).toBe(true);
    expect(m.customProgramCacheKey()).toBe('own|grid');
    expect(sh.fragmentShader).toContain('iblIrradiance += gridLight(');
    expect(sh.fragmentShader).toContain('if ( uGridOn > 0.5 && abs( spotLight.decay');
    expect(Object.keys(sh.uniforms)).toContain('uGrid');
  });
});
