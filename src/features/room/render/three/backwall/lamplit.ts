// The light of the back wall's two lamps on what the light bake has no map for: the server racks. The rack's lamp (`RACK_LAMP`) lights their fronts, the wall's lamp
// (over `PICTURE`) the full rack's rear. Neither is ever a live light of the scene, as each live light costs every surface of the room; the still things have
// their light in the bake, and the racks' materials work it out themselves, with no shadow.
import { Color, MeshStandardMaterial, Vector4 } from 'three';
import type * as threeTypes from 'three';
import { glows } from '@/core/render/three/merge';
import { isMesh } from '@/core/render/three/nodes';
import { CEIL_Y, FRONT_Z } from '../roomplan';
import { PICTURE, RACK_LAMP, RACK_PLACE } from './plan';

/** The lamp's light now: its colour times its intensity (the room sets it each frame; black: it is off). */
export const RACK_LAMP_LIGHT = { value: new Color(0, 0, 0) };
/** The wall lamp's, the same way, and where it hangs (world). The light it leaves behind the rack does not go far in between the servers (`IN`). */
export const WALL_LAMP_LIGHT = { value: new Color(0, 0, 0) };
export const WALL_LAMP = { x: PICTURE.x + PICTURE.w / 2, y: 400 - PICTURE.y, z: FRONT_Z - 1600 };
/** How far in from a rack's rear the wall lamp's light goes. */
export const IN = 4500;
/** Where the wall lamp's light is on a thing: `dot(it, vec4(world, 1))` is 0 where it ends and 1 where it is whole. This one is for what hangs on the back wall; a rack sets its own (`setShade`). */
export interface LampIn {
  value: threeTypes.Vector4;
}
export const ON_WALL: LampIn = { value: new Vector4(0, 0, 1 / IN, 1 - RACK_PLACE.z / IN) };
/** Nowhere: its shade sends the light down, so what hangs over it (the cable ladder) has none. */
export const OVER_LAMP: LampIn = { value: new Vector4(0, 0, 0, -1) };

/** The full rack's two light bars beside its front posts: their light at a unit from them (`shade.ts` has it on the rack), and their glow. The room sets both. */
export const RACK_BARS = {
  light: { value: new Color(0, 0, 0) },
  glow: new MeshStandardMaterial({ color: 0xe8_e4_dc, roughness: 0.5, emissive: 0xff_d9_ae, emissiveIntensity: 0 }),
};

/** A material with no patch: its program key tells one that has none. */
const PLAIN = new MeshStandardMaterial();

const vec3 = (x: number, y: number, z: number): string => `vec3(${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`;

/** The spot by the shader's own surface model, so a metal takes its glint too. */
const SPOT = `#include <lights_fragment_begin>
  if (uRackLamp.r + uRackLamp.g + uRackLamp.b > 0.0) {
    vec3 lampAt = ${vec3(RACK_LAMP.x, -CEIL_Y, RACK_LAMP.z)};
    vec3 lampTo = (viewMatrix * vec4(lampAt, 1.0)).xyz - geometryPosition;
    float lampD = max(length(lampTo), 1.0);
    vec3 lampAim = normalize((viewMatrix * vec4(${vec3(RACK_LAMP.aim.x, -RACK_LAMP.aim.y, RACK_LAMP.aim.z)} - lampAt, 0.0)).xyz);
    IncidentLight lampLight;
    lampLight.direction = lampTo / lampD;
    lampLight.color = uRackLamp * smoothstep(${Math.cos(RACK_LAMP.cone).toFixed(4)}, 1.0, dot(-lampLight.direction, lampAim)) / (lampD * lampD);
    lampLight.visible = true;
    RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    float lampIn = smoothstep(0.0, 1.0, dot(uLampIn, vec4(cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition, 1.0)));
    if (lampIn > 0.0) {
      // (the wall under the lamp gives its light back, so it comes to each height from nearer than the lamp)
      vec3 wallAt = ${vec3(WALL_LAMP.x, WALL_LAMP.y, WALL_LAMP.z)};
      wallAt.y = mix(wallAt.y, (cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition).y, 0.5);
      lampTo = (viewMatrix * vec4(wallAt, 1.0)).xyz - geometryPosition;
      lampD = max(length(lampTo), 5000.0);
      lampLight.direction = normalize(lampTo);
      lampLight.color = uWallLamp * lampIn / (lampD * lampD);
      RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }`;

/**
 * The solid things under `root` take the lamp's light (or another `patch`): each material as a copy of its own, for the room and the PC share some of them.
 * `lit`: the copies made so far, where several roots share them.
 */
export function lampLitUnder(
  root: threeTypes.Object3D,
  patch: (m: threeTypes.MeshStandardMaterial) => threeTypes.MeshStandardMaterial = lampLit,
  lit = new Map<threeTypes.Material, threeTypes.MeshStandardMaterial>(),
): void {
  root.traverse((o) => {
    if (!isMesh(o) || !(o.material instanceof MeshStandardMaterial) || glows(o)) {
      return;
    }
    const own = o.material,
      patched = own.customProgramCacheKey() !== PLAIN.customProgramCacheKey();
    if (patched) {
      return; // (a copy would lose its patch)
    }
    const m = lit.get(own) ?? patch(own.clone());
    lit.set(own, m);
    o.material = m;
  });
}

/** Patches a material to take the two lamps' light (`within`: where the wall's lamp reaches it); keeps an `onBeforeCompile` it already has. */
export function lampLit<T extends threeTypes.MeshStandardMaterial>(m: T, within: LampIn = ON_WALL): T {
  const prev = m.onBeforeCompile.bind(m),
    key = `${m.customProgramCacheKey()}|rack-lamp`;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms['uRackLamp'] = RACK_LAMP_LIGHT;
    sh.uniforms['uWallLamp'] = WALL_LAMP_LIGHT;
    sh.uniforms['uLampIn'] = within;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uRackLamp;\nuniform vec3 uWallLamp;\nuniform vec4 uLampIn;',
      )
      .replace('#include <lights_fragment_begin>', SPOT);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
