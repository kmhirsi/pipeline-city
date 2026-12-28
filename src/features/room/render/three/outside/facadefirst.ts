// The buildings' two programs, started before the rest of the city (docs/render/load.md). Each is the longest of the boot by far (3 to 5 s alone on
// ANGLE D3D11, 9 s on a busy computer, where another takes 1 s): started with the city's they ended last, and the first picture waited for them.
import { BufferAttribute, BufferGeometry, Mesh, PerspectiveCamera, PointLight, Scene } from 'three';
import type * as threeTypes from 'three';
import { startPrograms } from '@/core/render/three/compile';
import { LIT_LAMPS, skyLights } from './citybuild';
import { withHaze } from './haze';
import type * as hazeTypes from './haze';
import { shadowSize } from './sunmap';
import { facadeMaterial } from './towers/facade';

/** What the programs are made for, as the city draws them later: three makes the same key of it, and the city's own materials then find them. */
interface AsDrawn {
  /** The sky's filtered map on the city's scene. */
  sky: threeTypes.Texture | null;
  haze: hazeTypes.HazeUniforms;
  /** The facade's share of the pixel's width (`facadeMaterial`). */
  fw: number;
  /** The sun's shadow, by the level of the graphics settings. */
  shadows: number;
}

/** Starts them. Returns what lets go of them: call it once the city's own programs have started, or it links them again. */
export function startFacades(r: threeTypes.WebGLRenderer, { sky, haze, fw, shadows }: AsDrawn): () => void {
  const scene = new Scene(),
    { sun, bounce, moon } = skyLights(),
    { mat, far } = facadeMaterial(fw),
    geometry = new BufferGeometry();
  // (a wall's attributes that three keys a program by)
  for (const name of ['position', 'normal', 'color']) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(9), 3));
  }
  scene.environment = sky;
  shadowSize(sun, shadows);
  scene.add(sun, bounce, moon, ...Array.from({ length: LIT_LAMPS }, () => new PointLight()));
  for (const m of [mat, far]) {
    withHaze(m, haze);
    scene.add(new Mesh(geometry, m));
  }
  startPrograms(r, scene, { cam: new PerspectiveCamera() });
  return () => {
    mat.dispose();
    far.dispose();
    geometry.dispose();
  };
}
