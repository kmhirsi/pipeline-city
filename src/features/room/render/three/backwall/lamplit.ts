// The rack lamp's light on what the light bake has no map for: the server racks. The lamp (`RACK_LAMP`) is never a live light of the scene, as each live
// light costs every surface of the room; the still things have its light in the bake, and the racks' materials work it out themselves, with no shadow.
import { Color, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { glows } from '@/core/render/three/merge';
import { isMesh } from '@/core/render/three/nodes';
import { CEIL_Y } from '../roomplan';
import { RACK_LAMP } from './plan';

/** The lamp's light now: its colour times its intensity (the room sets it each frame; black: it is off). */
export const RACK_LAMP_LIGHT = { value: new Color(0, 0, 0) };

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
  }`;

/** The solid things under `root` take the lamp's light: each material as a copy of its own, for the room and the PC share some of them. */
export function lampLitUnder(root: threeTypes.Object3D): void {
  const lit = new Map<threeTypes.Material, threeTypes.MeshStandardMaterial>();
  root.traverse((o) => {
    if (!isMesh(o) || !(o.material instanceof MeshStandardMaterial) || glows(o)) {
      return;
    }
    const own = o.material,
      patched = own.customProgramCacheKey() !== PLAIN.customProgramCacheKey();
    if (patched) {
      return; // (a copy would lose its patch)
    }
    const m = lit.get(own) ?? lampLit(own.clone());
    lit.set(own, m);
    o.material = m;
  });
}

/** Patches a material to take the rack lamp's light; keeps an `onBeforeCompile` it already has. */
export function lampLit<T extends threeTypes.MeshStandardMaterial>(m: T): T {
  const prev = m.onBeforeCompile.bind(m),
    key = `${m.customProgramCacheKey()}|rack-lamp`;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms['uRackLamp'] = RACK_LAMP_LIGHT;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRackLamp;')
      .replace('#include <lights_fragment_begin>', SPOT);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
