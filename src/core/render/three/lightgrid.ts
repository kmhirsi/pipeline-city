// The room's light on what can stand anywhere in it (`src/features/room/light.md`, "The grid"): the light bake has no map for a rack or a shelf, so it also bakes the
// light at a grid of points, on six small faces at each (one to each side of the axes: an "ambient cube"). `LightGrid` sums the light groups by their live
// levels, as `LightmapMix` does for the maps, into one small 3D texture. A material with the patch `gridLit` takes its indirect diffuse light from there, at its own place
// and by its own normal, and skips the window's stand-in light: the grid holds the window whole, as the maps do.
import {
  ClampToEdgeWrapping,
  Data3DTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
  ShaderChunk,
  Vector3,
} from 'three';
import type * as threeTypes from 'three';
import { STAND_IN_SPOT, standInSkip } from './lightmapapply';
import type * as bakeTypes from './lightmapbake';

/** The sides of a point's six faces, in the file's order: +x, -x, +y, -y, +z, -z. */
export const GRID_SIDES = 6;

/** What the patched materials read: the one room's grid. `on` is 0 until a bake with a grid is in: they take the probe's light till then. */
export const ROOM_GRID = {
  map: { value: null as threeTypes.Data3DTexture | null },
  from: { value: new Vector3() },
  /** One over the way between two points. */
  per: { value: new Vector3() },
  size: { value: new Vector3(1, 1, 1) },
  on: { value: 0 },
};

type Level = number | threeTypes.Color;

/** The grid's light for the live levels of the groups. */
export class LightGrid {
  private readonly texture: Data3DTexture;
  private readonly texels: Uint16Array<ArrayBuffer>;
  private readonly sum: Float32Array;
  private readonly light: Float32Array;
  private readonly leads: ReadonlyMap<string, number>;

  constructor(
    private readonly plan: bakeTypes.BakeGrid,
    halves: Uint16Array,
    groups: bakeTypes.BakeManifest['groups'],
  ) {
    const [nx, ny, nz] = plan.size,
      cells = nx * ny * nz * GRID_SIDES;
    this.light = Float32Array.from(halves, (h) => DataUtils.fromHalfFloat(h));
    this.sum = new Float32Array(3 * cells);
    this.texels = new Uint16Array(4 * cells);
    this.leads = new Map(groups.map((g) => [g.id, g.lead === undefined || g.lead === 0 ? 1 : g.lead]));
    const t = new Data3DTexture(this.texels, nx, ny, nz * GRID_SIDES);
    t.format = RGBAFormat;
    t.type = HalfFloatType;
    t.magFilter = LinearFilter;
    t.minFilter = LinearFilter;
    t.wrapS = ClampToEdgeWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.wrapR = ClampToEdgeWrapping;
    this.texture = t;
  }

  /** The room's materials read this grid from now on. */
  use(): void {
    const { size, from, step } = this.plan;
    ROOM_GRID.map.value = this.texture;
    ROOM_GRID.from.value.set(...from);
    ROOM_GRID.per.value.set(1 / step[0], 1 / step[1], 1 / step[2]);
    ROOM_GRID.size.value.set(...size);
    ROOM_GRID.on.value = 1;
  }

  /** Sums the groups by their levels (as `LightmapMix.mix` takes them). */
  mix(levels: ReadonlyMap<string, Level>): void {
    const { sum, texels } = this;
    sum.fill(0);
    for (const [k, id] of this.plan.groups.entries()) {
      this.add(k, levels.get(id) ?? 0, this.leads.get(id) ?? 1);
    }
    for (let i = 0, o = 0; i < sum.length; i += 3, o += 4) {
      for (const c of [0, 1, 2]) {
        texels[o + c] = DataUtils.toHalfFloat(Math.min(65_504, sum[i + c] ?? 0));
      }
    }
    this.texture.needsUpdate = true;
  }

  private add(k: number, level: Level, lead: number): void {
    const by = typeof level === 'number' ? [level, level, level] : [level.r, level.g, level.b];
    if (Math.max(...by) <= 0) {
      return;
    }
    const { sum, light } = this,
      at = k * sum.length;
    for (const [c, l] of by.entries()) {
      const s = l / lead;
      for (let i = c; i < sum.length; i += 3) {
        sum[i] = (sum[i] ?? 0) + (light[at + i] ?? 0) * s;
      }
    }
  }

  dispose(): void {
    if (ROOM_GRID.map.value === this.texture) {
      ROOM_GRID.map.value = null;
      ROOM_GRID.on.value = 0;
    }
    this.texture.dispose();
  }
}

/** How far off its surface a point reads the grid (units, 8 cm): so a thing at a wall takes the room's light, not the wall's inside. */
const OFF = 1500;
const HEAD = /* glsl */ `#include <common>
uniform highp sampler3D uGrid;
uniform vec3 uGridFrom, uGridPer, uGridSize;
uniform float uGridOn;
vec3 gridSide( vec3 at, float side ) {
  vec3 cell = vec3( at.xy, side * uGridSize.z + at.z ) + 0.5;
  return texture( uGrid, cell / vec3( uGridSize.xy, ${GRID_SIDES.toFixed(1)} * uGridSize.z ) ).rgb;
}
vec3 gridLight( vec3 at, vec3 n ) {
  vec3 p = clamp( ( at + n * ${OFF.toFixed(1)} - uGridFrom ) * uGridPer, vec3( 0.0 ), uGridSize - 1.0 ), k = n * n;
  return k.x * gridSide( p, n.x > 0.0 ? 0.0 : 1.0 ) + k.y * gridSide( p, n.y > 0.0 ? 2.0 : 3.0 ) + k.z * gridSide( p, n.z > 0.0 ? 4.0 : 5.0 );
}`;
const PROBE = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
const GRID = /* glsl */ `if ( uGridOn > 0.5 ) {
        mat3 gridBack = transpose( mat3( viewMatrix ) );
        iblIrradiance += gridLight( cameraPosition + gridBack * geometryPosition, normalize( gridBack * geometryNormal ) );
      } else {
        ${PROBE}
      }`;
const MAPS = ShaderChunk.lights_fragment_maps.replace(PROBE, GRID),
  BEGIN = ShaderChunk.lights_fragment_begin.replace(STAND_IN_SPOT, standInSkip('uGridOn > 0.5'));

/**
 * Patches `m` to take its indirect diffuse light from the room's grid (its reflections stay the probe's), and to skip the window's stand-in light. Keeps an
 * `onBeforeCompile` it already has; a patch that puts its own lights after three's (`lampLit`) goes on before this one.
 */
export function gridLit<M extends threeTypes.Material>(m: M): M {
  const prev = m.onBeforeCompile.bind(m),
    key = `${m.customProgramCacheKey()}|grid`;
  m.onBeforeCompile = (sh: threeTypes.WebGLProgramParametersWithUniforms, r: threeTypes.WebGLRenderer) => {
    prev(sh, r);
    Object.assign(sh.uniforms, {
      uGrid: ROOM_GRID.map,
      uGridFrom: ROOM_GRID.from,
      uGridPer: ROOM_GRID.per,
      uGridSize: ROOM_GRID.size,
      uGridOn: ROOM_GRID.on,
    });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', HEAD)
      .replace('#include <lights_fragment_maps>', MAPS)
      .replace('#include <lights_fragment_begin>', BEGIN);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
