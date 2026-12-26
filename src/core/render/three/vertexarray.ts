// A vertex array of three's (`WebGLBindingStates` makes one for each geometry and program) and what it points at.
import type * as threeTypes from 'three';
import type * as partTypes from './threeparts';

type Attribute = threeTypes.BufferAttribute | threeTypes.InterleavedBufferAttribute | threeTypes.GLBufferAttribute;

/** What a vertex array is for. */
export interface Shape {
  geometry: threeTypes.BufferGeometry;
  object: threeTypes.Object3D;
}

export const isInstanced = (o: threeTypes.Object3D): o is threeTypes.InstancedMesh => 'isInstancedMesh' in o;

/** What `array` points at. three points it elsewhere when another mesh with the same geometry, or a new attribute, takes it. */
export class VertexArray {
  /** Deleted, or it points elsewhere now. */
  stale = false;
  private readonly index: threeTypes.BufferAttribute | null;
  private readonly indexVersion: number;
  private readonly attributes: readonly (readonly [name: string, attribute: Attribute | undefined])[];
  private readonly matrices: threeTypes.InstancedBufferAttribute | null;
  private readonly colours: threeTypes.InstancedBufferAttribute | null;

  constructor(
    readonly array: WebGLVertexArrayObject,
    readonly program: partTypes.Program,
    { geometry, object }: Shape,
  ) {
    this.index = geometry.index;
    this.indexVersion = geometry.index?.version ?? 0;
    this.attributes = Object.keys(program.getAttributes()).map((name) => [name, geometry.attributes[name]] as const);
    this.matrices = isInstanced(object) ? object.instanceMatrix : null;
    this.colours = isInstanced(object) ? object.instanceColor : null;
  }

  /** It holds this mesh as it is now. */
  holds(geometry: threeTypes.BufferGeometry, object: threeTypes.Object3D): boolean {
    const { index } = geometry;
    // (three sends a changed index as it binds the vertex array, not before: so that draw is its own)
    if (this.stale || this.index !== index || (index?.version ?? 0) !== this.indexVersion) {
      return false;
    }
    const many = isInstanced(object);
    if (
      (many ? object.instanceMatrix : null) !== this.matrices ||
      (many ? object.instanceColor : null) !== this.colours
    ) {
      return false;
    }
    const { attributes } = geometry;
    for (const [name, attribute] of this.attributes) {
      if (attributes[name] !== attribute) {
        return false;
      }
    }
    return true;
  }
}
