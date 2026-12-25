// The buildings' depth, drawn before any of the city's colour (`citybuild.ts`): the facades' shader is most of what the picture costs, and with
// the depth in place it runs only for the walls the eye sees, not for each wall behind another. The picture is the same.
import { Mesh, ShaderMaterial } from 'three';
import type * as threeTypes from 'three';
import { Kind } from './basics';
import type { FacadeUniforms } from './facade';
import { VERT_WIDEN } from './shaderLib';

/** Drawn before every other mesh of the city (their render orders are 0 and up). */
const FIRST = -1;

/**
 * The depth's material: the facade's own shape (its thin things widened as the facade's, `VERT_WIDEN`), no colour. It lies a hair behind the
 * facade (`polygonOffset`), so a rounding between the two shaders never hides a wall from its own colour.
 */
export function depthMaterial({ pixel }: Pick<FacadeUniforms, 'pixel'>): ShaderMaterial {
  return new ShaderMaterial({
    name: 'outside-depth',
    uniforms: { fPixel: pixel },
    vertexShader: `attribute vec4 look;
attribute vec3 aux;
uniform float fPixel;
void main() {
  vec3 transformed = position;
  float vWide;
  ${VERT_WIDEN}
  // (three's own steps, in its order: another order rounds otherwise, and a pixel on a wall's edge has a depth here and no colour there)
  vec4 mvPosition = vec4(transformed, 1.0);
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
  // (a grille has holes, which the facade's fragment cuts: no depth, all its corners at one place out of the view)
  if (fk == ${Kind.Grille}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: 4,
  });
}

/** The name of a mesh that draws only depth: nothing of it shows. */
export const DEPTH = 'depth';

/** The depth of `mesh`, for its child: it draws what the mesh does (one geometry, so one draw range), and hides with it. */
export function depthOf(mesh: threeTypes.Mesh, material: ShaderMaterial): threeTypes.Mesh {
  const depth = new Mesh(mesh.geometry, material);
  depth.name = DEPTH;
  depth.renderOrder = FIRST;
  return depth;
}
