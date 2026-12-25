// The buildings' material (`rings.ts` builds their geometry): a standard one whose colour, roughness, metalness and glow the facade's shader
// paints (`shaderLib.ts`, `shaderWall.ts`, `shaderKinds.ts`), with the uniforms the view sets by the hour and the signs' print (`signatlas.ts`).
import { Color, MeshStandardMaterial, ShaderChunk, Vector3 } from 'three';
import { FRAG_COMMON, VERT_BEGIN, VERT_COMMON } from './shaderLib';
import { FRAG_KINDS } from './shaderKinds';
import { FRAG_SIGN_LIB } from './shaderSign';
import { signAtlas } from './signatlas';
import { FRAG_WALL } from './shaderWall';
import type { WebGLProgramParametersWithUniforms } from './types';

/** The facade's light by the hour: the lit rooms' share of their full glow at night, the clock for the beacons, the sun (direction, colour) and the horizon's colour, for what the glass mirrors and the shadows on a wall; and a picture's pixel in metres for each metre away. */
export interface FacadeUniforms {
  night: { value: number };
  time: { value: number };
  sun: { value: Vector3 };
  sunCol: { value: Color };
  hor: { value: Color };
  pixel: { value: number };
}

/** The sky's light, a little less blue than the sky: the clouds and the city's own walls send some of it. */
const AO_FRAGMENT =
  'reflectedLight.directDiffuse *= fVis;\nreflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.55, 0.15))), 0.45) * fAo;\nreflectedLight.indirectSpecular *= fAo * fSpec;\n#include <aomap_fragment>';

/** Three's standard shader sh with the facade's: its uniforms u, its attributes, and its colour, roughness, metalness and glow. */
function facadeShader(sh: WebGLProgramParametersWithUniforms, u: FacadeUniforms): void {
  sh.uniforms['fNight'] = u.night;
  sh.uniforms['fTime'] = u.time;
  sh.uniforms['fSun'] = u.sun;
  sh.uniforms['fSunCol'] = u.sunCol;
  sh.uniforms['fHor'] = u.hor;
  sh.uniforms['fPixel'] = u.pixel;
  sh.uniforms['fSigns'] = { value: signAtlas() };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', VERT_COMMON)
    .replace('#include <begin_vertex>', VERT_BEGIN);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', FRAG_COMMON + FRAG_SIGN_LIB)
    .replace('#include <color_fragment>', `${FRAG_WALL}\n${FRAG_KINDS}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = fRough;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = fMetal;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + fTilt);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fGlow;')
    .replace('#include <aomap_fragment>', AO_FRAGMENT);
}

/** The street lamps' PointLights reach this far (m, `citybuild.ts`): past it a lamp gives no light at all. */
export const STREET_REACH = 45;
/**
 * A ring of buildings from this far from the window (m, a ring's edge) is out of every lit street lamp's reach (`towers.test.ts` checks it):
 * its walls take the `far` material, the same shader without the loop over the lamps. The loop gave them 0, so the picture is the same.
 */
export const FAR_FROM = 300;

const POINT_LOOP = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
/** Three's direct lights without the loop over the PointLights. */
const farLights = (): string => ShaderChunk.lights_fragment_begin.replace(POINT_LOOP, '#if 0');

/** Where a wall's windows go to their mean: by the pixel's share of a bay and of a storey (`shaderWall.ts`). */
const TO_MEAN = 'float cx = smoothstep(0.1, 0.35, fw.x), cy = smoothstep(0.1, 0.35, fw.y)';
/** The same at `fw` of the pixel's width (the windows' edges keep the true width). */
export const toMeanAt = (fw: number): string =>
  `float cx = smoothstep(0.1, 0.35, fw.x * ${fw.toFixed(3)}), cy = smoothstep(0.1, 0.35, fw.y * ${fw.toFixed(3)})`;

/** A facade material on the uniforms `u`. `far`: for the walls no street lamp reaches. `fw`: see `facadeMaterial`. */
function facadeOn(u: FacadeUniforms, far: boolean, fw: number): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  if (fw === 1) {
    // (High's own lines in the shader: its signs' light, a wide lit zone's hold; Medium's picture and Low's twin do not take them)
    mat.defines = { ...mat.defines, F_HIGH: '' };
  }
  mat.onBeforeCompile = (sh) => {
    facadeShader(sh, u);
    if (far) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', farLights());
    }
    if (fw !== 1) {
      sh.fragmentShader = sh.fragmentShader.replace(TO_MEAN, toMeanAt(fw));
    }
  };
  mat.customProgramCacheKey = () => `outside-facade${far ? '-far' : ''}${fw === 1 ? '' : `-${String(fw)}`}`;
  return mat;
}

/**
 * The buildings' material: a standard one whose colour, roughness, metalness and glow the facade's shader paints. `far`: the same for the
 * rings from `FAR_FROM` on. `fw`: a wall's windows go to their mean at this share of the pixel's width (1: High's shader as it is; Medium's
 * coarser picture takes less, `MEDIUM_FW`).
 */
export function facadeMaterial(fw = 1): { mat: MeshStandardMaterial; far: MeshStandardMaterial; u: FacadeUniforms } {
  const u: FacadeUniforms = {
    night: { value: 0 },
    time: { value: 0 },
    sun: { value: new Vector3(0, 1, 0) },
    sunCol: { value: new Color(0, 0, 0) },
    hor: { value: new Color(0, 0, 0) },
    pixel: { value: 0 },
  };
  return { mat: facadeOn(u, false, fw), far: facadeOn(u, true, fw), u };
}
