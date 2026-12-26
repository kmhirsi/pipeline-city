// What a draw that three did leaves behind so that the next ones need no more than its GL calls (`fastdraw.ts`): the program with the uniforms
// each object sets, and the way the mesh was drawn.
import type * as threeTypes from 'three';
import type { MaterialLook } from './materiallook';
import type * as partTypes from './threeparts';
import { isInstanced } from './vertexarray';
import type * as arrayTypes from './vertexarray';

/** The samplers three sets before a material's own, in its order. */
export const SHADOW_MAPS = ['sunShadowMap', 'directionalShadowMap', 'spotShadowMap', 'pointShadowMap'] as const;

/** A program and the uniforms that a render or an object sets on it. */
export class ProgramCut {
  /** Its shadow maps' samplers, which take the first texture units, and their names in one string. */
  readonly shadows: readonly (readonly [name: string, uniform: partTypes.Uniform])[];
  readonly shadowKey: string;
  /** It has no uniform that only three sets. */
  readonly known: boolean;
  /** The render its camera and its lights were set for. */
  render = -1;
  private readonly projection: partTypes.Uniform | undefined;
  private readonly view: partTypes.Uniform | undefined;
  private readonly eye: partTypes.Uniform | undefined;
  private readonly flat: partTypes.Uniform | undefined;
  private readonly shaded: partTypes.Uniform | undefined;
  private readonly modelView: partTypes.Uniform | undefined;
  private readonly normal: partTypes.Uniform | undefined;
  private readonly model: partTypes.Uniform | undefined;

  constructor(readonly program: partTypes.Program) {
    const { map } = program.getUniforms();
    this.projection = map['projectionMatrix'];
    this.view = map['viewMatrix'];
    this.eye = map['cameraPosition'];
    this.flat = map['isOrthographic'];
    this.shaded = map['receiveShadow'];
    this.modelView = map['modelViewMatrix'];
    this.normal = map['normalMatrix'];
    this.model = map['modelMatrix'];
    this.shadows = SHADOW_MAPS.flatMap((name) => (map[name] ? [[name, map[name]] as const] : []));
    this.shadowKey = this.shadows.map(([name]) => name).join(' ');
    this.known = !map['toneMappingExposure'] && !map['logDepthBufFC'];
  }

  /** The camera's values (`eye` is room for its place). */
  sendCamera(gl: WebGL2RenderingContext, camera: threeTypes.Camera, eye: threeTypes.Vector3): void {
    this.projection?.setValue(gl, camera.projectionMatrix);
    this.view?.setValue(gl, camera.matrixWorldInverse);
    this.eye?.setValue(gl, eye.setFromMatrixPosition(camera.matrixWorld));
    this.flat?.setValue(gl, 'isOrthographicCamera' in camera);
  }

  /** The object's values. */
  sendObject(gl: WebGL2RenderingContext, object: threeTypes.Object3D): void {
    this.shaded?.setValue(gl, object.receiveShadow);
    this.modelView?.setValue(gl, object.modelViewMatrix);
    this.normal?.setValue(gl, object.normalMatrix);
    this.model?.setValue(gl, object.matrixWorld);
  }
}

/** What three draws, by its `renderBufferDirect`: camera, scene, geometry, material, object, group. */
export type Draw = Parameters<threeTypes.WebGLRenderer['renderBufferDirect']>;

/** How a mesh was drawn with a material. */
export interface DrawRecord {
  gl: WebGL2RenderingContext;
  material: threeTypes.Material;
  version: number;
  geometry: threeTypes.BufferGeometry;
  look: MaterialLook;
  cut: ProgramCut;
  /** The program's GL object: three takes it from a program that no material has any more. */
  program: WebGLProgram;
  array: arrayTypes.VertexArray;
  /** The GL type and the bytes of an index (0: no index). */
  type: number;
  bytes: number;
}

/** The physical material's effects and textures that no material of the game has. */
const RARE = [
  'transmission',
  'iridescence',
  'anisotropy',
  'dispersion',
  'retroreflectivity',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularIntensityMap',
  'specularColorMap',
  'diffuseRoughnessMap',
];

/** The kinds of material whose uniforms are known here: basic with no environment, Lambert, standard, cloth and lacquer (physical), the game's own shaders. */
function isPlain(m: threeTypes.Material): boolean {
  if (('wireframe' in m && m.wireframe === true) || ('lights' in m && m.lights === true)) {
    return false;
  }
  if ('isShaderMaterial' in m) {
    return !('uniformsGroups' in m && Array.isArray(m.uniformsGroups) && m.uniformsGroups.length > 0);
  }
  if ('isMeshBasicMaterial' in m) {
    return !('envMap' in m && m.envMap !== null);
  }
  if ('isMeshPhysicalMaterial' in m && RARE.some((name) => Boolean(Reflect.get(m, name)))) {
    return false;
  }
  return 'isMeshLambertMaterial' in m || 'isMeshStandardMaterial' in m;
}

/** A mesh, one or many, with no bones, no morphs and no batch, in a material of a known kind. */
export function isPlainDraw(shape: arrayTypes.Shape, material: threeTypes.Material): boolean {
  const { geometry, object } = shape;
  return (
    'isMesh' in object &&
    !('isSkinnedMesh' in object) &&
    !('isBatchedMesh' in object) &&
    !(isInstanced(object) && object.morphTexture !== null) &&
    !('isInstancedBufferGeometry' in geometry) &&
    Object.keys(geometry.morphAttributes).length === 0 &&
    isPlain(material)
  );
}
