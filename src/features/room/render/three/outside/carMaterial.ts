// The cars' one material (`cars.ts`): each part of a model (`carModel.ts`) painted by its code.
import { MeshPhysicalMaterial } from 'three';

/** The cars' light by the hour: 0 by day, 1 at full night. */
export interface CarLight {
  night: { value: number };
}

/** Each part's paint, roughness, metal, clearcoat and glow, by its code (`Part` in `carModel.ts`). */
const PARTS = /* glsl */ `
int cp = int(vPart + 0.5);
float cR = 0.5, cM = 0.0, cCoat = 0.0;
vec3 cGlow = vec3(0.0);
// the street lamps' light on a car at night, most on what faces up: its paint keeps its colour, its glass a warm sheen
float cUp = max(dot(normalize(vNormal), normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))), 0.0);
vec3 cLamp = vec3(1.0, 0.58, 0.26) * cNight * (0.3 + 0.7 * cUp);
if (cp == 0 || cp == 8) { diffuseColor.rgb = cp == 8 ? vec3(0.86, 0.58, 0.03) : vColor.rgb; cR = 0.36; cM = 0.45; cCoat = 1.0; cGlow = diffuseColor.rgb * cLamp * 0.55; }
else if (cp == 9) { diffuseColor.rgb = vec3(0.9, 0.86, 0.7); cR = 0.4; cGlow = vec3(1.0, 0.82, 0.4) * (0.2 + cNight * 5.0); }
else if (cp == 1) { diffuseColor.rgb = vec3(0.01, 0.012, 0.016); cR = 0.05; cM = 0.6; cGlow = cLamp * 0.07; }
else if (cp == 2) { diffuseColor.rgb = vec3(0.018); cR = 0.92; }
else if (cp == 3) { diffuseColor.rgb = vec3(0.55, 0.56, 0.58); cR = 0.3; cM = 0.9; }
else if (cp == 4) { diffuseColor.rgb = vec3(0.8, 0.82, 0.85); cR = 0.1; cM = 0.3; cGlow = vec3(1.0, 0.95, 0.86) * vLit.x * (0.5 + cNight * 26.0); }
else if (cp == 5) { diffuseColor.rgb = vec3(0.3, 0.02, 0.02); cR = 0.25; cGlow = vec3(1.0, 0.05, 0.02) * (vLit.x * cNight * 7.0 + vLit.y * (1.5 + cNight * 10.0)); }
else if (cp == 6) { diffuseColor.rgb = vec3(0.85); cR = 0.5; }
else if (cp == 10) { diffuseColor.rgb = vec3(0.8, 0.81, 0.78); cR = 0.75; cCoat = 0.08; cGlow = diffuseColor.rgb * cLamp * 0.55; }
else if (cp == 11) { diffuseColor.rgb = vec3(0.02, 0.024, 0.03); cR = 0.08; cM = 0.5; cGlow = cLamp * 0.07 + vec3(1.0, 0.84, 0.6) * vLit.x * cNight * 0.36; }
else if (cp == 12) { diffuseColor.rgb = vec3(0.5, 0.3, 0.05); cR = 0.4; cGlow = vec3(1.0, 0.5, 0.1) * (0.3 + cNight * 0.7); }
else { diffuseColor.rgb = vec3(0.015); cR = 0.6; }`;

/** A heavy's off-white roof in the shade takes the sky's light, a deep blue: most of that blue goes, so the roof stays off-white from above. */
const ROOF = /* glsl */ `
if (cp == 10) {
  vec3 cSky = reflectedLight.indirectDiffuse;
  reflectedLight.indirectDiffuse = mix(cSky, vec3(1.5 * dot(cSky, vec3(0.3, 0.59, 0.11))), 0.8 * cUp);
}`;

/** The cars' one material: each part painted by its vertices' `part`, the paint from the instance's colour (a cab's is its own yellow), the lamps lit by its `lit` (head lamps, brake); at night the street lamps' light on its paint and glass. `coat` false (Low): no clearcoat, the paint is matt. */
export function carMaterial(u: CarLight, coat = true): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    color: 0xff_ff_ff,
    roughness: 0.4,
    metalness: 0.3,
    clearcoat: coat ? 1 : 0,
    clearcoatRoughness: 0.12,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms['cNight'] = u.night;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float part;\nattribute float form;\nattribute float pick;\nattribute vec2 lit;\nvarying float vPart;\nvarying vec2 vLit;',
      )
      // (a heavy's mesh holds the bus and the truck: an instance keeps the form it picks, the other folds to a point)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPart = part; vLit = lit;\nif (abs(form - pick) > 0.5) { transformed = vec3(0.0); }',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float cNight;\nvarying float vPart;\nvarying vec2 vLit;',
      )
      .replace('#include <color_fragment>', PARTS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cM;')
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= cCoat;\n#endif',
      )
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${ROOF}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cGlow;');
  };
  mat.customProgramCacheKey = () => 'outside-car';
  return mat;
}
