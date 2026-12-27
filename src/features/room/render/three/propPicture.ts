// A monitor's lit panel (`propMonitorParts.ts`): the picture's material, and the anti-glare glass over it.
import { AdditiveBlending, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { DECODE_SRGB } from '@/core/render/three/artlod';
import type * as geometryTypes from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';

/** How much the picture's light falls off at its corners (the backlight), and what is left of it at a flat look (the cell). */
const EDGE_FALL = 0.14,
  SLANT_LEFT = 0.5;

/**
 * The picture's material: the canvas as the panel's own light (`rawSrgb`, decoded in the shader). An LCD is not an even light: it is a little
 * dimmer toward its corners and at a slant look, so the picture reads as a lit panel behind the glass, not as a print on it.
 */
export function pictureMaterial(map: threeTypes.Texture | null): MeshBasicMaterial {
  const m = Object.assign(new MeshBasicMaterial({ map, toneMapped: false }), { defines: { ...DECODE_SRGB } });
  const pars = 'varying vec2 vPanelUv;\nvarying vec3 vPanelN;\nvarying vec3 vPanelEye;';
  m.onBeforeCompile = (sh): void => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${pars}`)
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvPanelUv = uv;\nvPanelN = normalMatrix * normal;\nvPanelEye = -mvPosition.xyz;',
      );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${pars}`).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      // (clamped: on the panel's side, thinner than a pixel, the uv is read far outside the face, and a colour below 0 makes a white dot)
      vec2 panelAt = clamp( vPanelUv, 0.0, 1.0 ) - 0.5;
      float panelFace = abs( dot( normalize( vPanelN ), normalize( vPanelEye ) ) );
      diffuseColor.rgb *= ( 1.0 - ${(EDGE_FALL * 2).toFixed(3)} * dot( panelAt, panelAt ) ) * mix( ${SLANT_LEFT.toFixed(3)}, 1.0, panelFace );`,
    );
  };
  return m;
}

/**
 * The panel's glass: no colour of its own, only what it mirrors (the lamps, the room), added over the picture and its black border as one
 * sheet. An anti-glare coat: a soft mirror (a lamp shows as a glow, not as its outline) that takes 6% of the light head-on and more at a
 * slant. The lights' own glints are left out: the screen's light stands just in front of it and would shine back as a white spot in its middle.
 */
export function screenGlass(): MeshStandardMaterial {
  const glassM = new MeshStandardMaterial({
    color: 0x60_60_60,
    roughness: 0.4,
    metalness: 1,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  glassM.onBeforeCompile = (sh): void => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3(0.0);',
    );
  };
  return glassM;
}

/** The glass pane over the panel's glass sheet `glass` (monitor3d.ts `glassRect`: the picture and its black border). */
export function glassPane(glass: geometryTypes.RectLike, z0: number): threeTypes.Object3D {
  const pane = new Mesh(new PlaneGeometry(glass.w, glass.h), screenGlass());
  pane.position.set(glass.x + glass.w / 2, -(glass.y + glass.h / 2), z0 + 186);
  return seeThrough(pane);
}
