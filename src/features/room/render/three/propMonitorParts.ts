// The monitor's hardware round its picture (`propMonitor.ts`): the body, the bias light, the LED and the glass.
import {
  AdditiveBlending,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RectAreaLight,
  Shape,
} from 'three';
import type * as threeTypes from 'three';
import { DECODE_SRGB } from '@/core/render/three/artlod';
import { lowDetail } from '@/core/render/three/detail';
import { extrude, SEG } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mergeWithin } from '@/core/render/three/merge';
import { seeThrough } from '@/core/render/three/pick';
import { monitorBody } from './monitor3d';
import { roundRect } from './monitorparts';
import { NEON_WASH } from './palette';
import { MM } from './propUnits';

/** Where the monitor stands: the desk top's height (2D y down) and the depth of its back. */
export interface MonitorMount {
  deskY: number;
  z0: number;
}

/** The body: the panel, the back housing, the bracket, the stand, the ports (monitor3d.ts). */
export function addBody(
  root: threeTypes.Group,
  [m, screen]: readonly [geometryTypes.RectLike, geometryTypes.RectLike],
  mount: MonitorMount,
): void {
  // (its baked occlusion: the column into the back, the foot on the desk; `vertexao.ts`)
  root.userData['ao'] = 40 * MM;
  const body = monitorBody(m, screen, mount);
  if (lowDetail()) {
    mergeWithin(body); // (Low: the housing, bracket and stand in a few draws)
  }
  root.add(body);
}

/** The bias light behind the back, facing the wall. */
export function biasLight(m: geometryTypes.RectLike, z0: number): RectAreaLight {
  const bias = new RectAreaLight(NEON_WASH, 0, m.w - 400, m.h - 400);
  // (behind the housing's hump and its mount boss, not inside them: the game's area light casts no shadow, but the light bake's does, and a
  // strip shut in the housing gave the wall no baked light)
  bias.position.set(m.x + m.w / 2, -(m.y + m.h / 2), z0 - 40 * MM);
  return bias;
}

/** The power light: a 5 mm light pipe in the chin's east end, a hair proud of it. */
export function powerLed(m: geometryTypes.RectLike, z0: number, lit: threeTypes.Material): threeTypes.Object3D {
  const pipe = new Shape();
  roundRect(pipe, [-58, -13, 58, 13], 13);
  const led = new Mesh(extrude(pipe, { depth: 4, bevelEnabled: false, curveSegments: SEG.caseCurve }), lit);
  led.position.set(m.x + m.w - 330, -(m.y + m.h - 248), z0 + 182);
  return seeThrough(led);
}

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
      vec2 panelAt = vPanelUv - 0.5;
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
function screenGlass(): MeshStandardMaterial {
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
