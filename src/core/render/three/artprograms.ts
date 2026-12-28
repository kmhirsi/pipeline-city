// The program of the 2D art in the 3D world (`artlod.ts`), linked with a picture's others. The first sheet of art is baked in the first frame that draws, so
// no mesh has its material when the programs start: it linked in that frame, and held the page for 0.9 to 1.4 s (docs/render/load.md).
import { DataTexture, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { artMaterial, FINISH } from './artfinish';
import { startPrograms } from './compile';
import type * as compileTypes from './compile';

/** A mesh as a sheet of art is (all the finishes have one program). It is never drawn or freed: three drops a program with its last material. */
let sheet: Mesh | null = null;

/** Starts linking the art's program, lit by `scene`. */
export function startArtPrograms(
  r: threeTypes.WebGLRenderer,
  scene: threeTypes.Scene,
  cam: threeTypes.Camera,
): compileTypes.Program[] {
  if (!sheet) {
    const texel = new DataTexture(new Uint8Array(4), 1, 1);
    sheet = new Mesh(new PlaneGeometry(1, 1), artMaterial(texel, FINISH.board));
    sheet.receiveShadow = true;
  }
  return startPrograms(r, sheet, { cam, scene });
}
