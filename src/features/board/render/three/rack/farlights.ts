// A rack's lights from afar (docs/render/rack.md, "From afar"): each server has some thirty small lights in six materials, and a full rack would spend a hundred
// draws on them. From afar all of a rack's lights are one mesh, whose corners take each light's colour as its own material has it now.
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { glows } from '@/core/render/three/merge';
import { isMesh } from '@/core/render/three/nodes';
import { UNDRAWN } from '@/core/render/three/pick';

type Lit = threeTypes.Mesh<threeTypes.BufferGeometry, threeTypes.MeshStandardMaterial>;
/** A light's corners in the one mesh, and the light it had there last. */
interface Span {
  from: Lit;
  start: number;
  count: number;
  level: number;
}

const TO = new Matrix4(),
  TRI = [new Vector3(), new Vector3(), new Vector3()] as const,
  WAY = new Vector3(),
  EDGE = new Vector3();
/** Adds to `places` the triangles of a light that look to the rack's front or its rear, in the frame `to` takes it to. */
function faces({ geometry: { index, attributes } }: Lit, to: Matrix4, places: number[]): void {
  const pos = attributes['position'];
  if (!pos) {
    return;
  }
  const count = index?.count ?? pos.count;
  for (let i = 0; i + 2 < count; i += 3) {
    for (const [k, v] of TRI.entries()) {
      v.fromBufferAttribute(pos, index?.getX(i + k) ?? i + k).applyMatrix4(to);
    }
    const [a, b, c] = TRI;
    WAY.subVectors(b, a).cross(EDGE.subVectors(c, a)).normalize();
    if (Math.abs(WAY.z) > 0.7) {
      places.push(...a, ...b, ...c);
    }
  }
}
const isLit = (o: threeTypes.Object3D): o is Lit =>
  isMesh(o) && !Array.isArray(o.material) && 'emissive' in o.material && glows(o);
/** A mark on a face (a label, a badge, a vent's picture) is one flat square up to this size, corner to corner: 18 cm. */
const MARK = 4200;
/** A mark is too small to read from where the far shapes draw, and each is a draw of its own. */
function isMark(o: threeTypes.Object3D): boolean {
  if (!isMesh(o) || (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) !== 6) {
    return false;
  }
  o.geometry.computeBoundingSphere();
  return (o.geometry.boundingSphere?.radius ?? 0) * 2 < MARK;
}

export class FarLights {
  readonly mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true }));
  private spans: Span[] = [];
  /** What the one mesh draws for, or what is too small to see: off every camera's layer while it is far. */
  hidden: readonly threeTypes.Object3D[] = [];
  private far = false;

  constructor(private readonly root: threeTypes.Object3D) {
    this.mesh.name = 'rack lights';
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.layers.set(UNDRAWN);
    root.add(this.mesh);
  }

  /** Read the lights again: a device came, went or moved. */
  build(): void {
    const { root, mesh, far } = this,
      lit: Lit[] = [],
      marks: threeTypes.Object3D[] = [],
      places: number[] = [];
    this.show(false);
    root.updateMatrixWorld(true);
    root.traverseVisible((o) => {
      if (o !== mesh && isLit(o)) {
        lit.push(o);
      } else if (o !== mesh && isMark(o)) {
        marks.push(o);
      }
    });
    this.hidden = [...lit, ...marks];
    const back = new Matrix4().copy(root.matrixWorld).invert();
    this.spans = lit.map((from) => {
      const start = places.length / 3;
      faces(from, TO.multiplyMatrices(back, from.matrixWorld), places);
      return { from, start, count: places.length / 3 - start, level: -1 };
    });
    mesh.geometry.dispose();
    mesh.geometry = new BufferGeometry();
    mesh.geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
    mesh.geometry.setAttribute('color', new BufferAttribute(new Float32Array(places.length), 3));
    this.show(far);
    this.shine();
  }

  /** From afar (true) the one mesh draws; from near the lights and the marks themselves. */
  show(far: boolean): void {
    this.far = far;
    this.mesh.layers.set(far && this.spans.length > 0 ? 0 : UNDRAWN);
    for (const o of this.hidden) {
      o.layers.set(far ? UNDRAWN : 0);
    }
  }

  /** Each light's colour as its material has it now; only what changed is written. */
  shine(): void {
    if (!this.far) {
      return;
    }
    const colour = this.mesh.geometry.getAttribute('color');
    for (const s of this.spans) {
      const { emissive, emissiveIntensity } = s.from.material;
      if (s.level !== emissiveIntensity && colour instanceof BufferAttribute) {
        s.level = emissiveIntensity;
        for (let i = s.start; i < s.start + s.count; i++) {
          colour.setXYZ(i, emissive.r * s.level, emissive.g * s.level, emissive.b * s.level);
        }
        colour.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    this.show(false);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
