// A specimen of a mesh: what makes its shader programs, and nothing else of it. Three keys a program by the material, by which inputs the geometry has
// and by how it is copied, not by its size. So an object that is gone keeps its programs with one small mesh for each of its looks (`part-kit.ts`).
import { BufferAttribute, BufferGeometry, InstancedMesh, Mesh } from 'three';
import type * as threeTypes from 'three';
import { isInstancedMesh, isMesh, materialsOf } from './nodes';

/** One vertex with the same inputs as `g`. */
function inputsOf(g: BufferGeometry): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    out.setAttribute(name, new BufferAttribute(new Float32Array(a.itemSize), a.itemSize));
  }
  return out;
}

/** What a program is made for, as three keys it: the materials, the geometry's inputs, the copies and the shadows it takes. */
const lookOf = (o: Mesh): string =>
  [
    materialsOf(o)
      .map((m) => m.uuid)
      .join(','),
    Object.keys(o.geometry.attributes).join(','),
    isInstancedMesh(o) ? `copies ${String(o.instanceColor !== null)}` : '',
    o.receiveShadow,
    o.castShadow,
  ].join('|');

/** A mesh that draws with the same programs as `o`. */
function specimenOf(o: Mesh): Mesh {
  const g = inputsOf(o.geometry);
  let out: Mesh = new Mesh(g, o.material);
  if (isInstancedMesh(o)) {
    const copies = new InstancedMesh(g, o.material, 1);
    copies.instanceColor = o.instanceColor;
    out = copies;
  }
  out.castShadow = o.castShadow;
  out.receiveShadow = o.receiveShadow;
  return out;
}

/** A specimen for each look under `root`. */
export function specimens(root: threeTypes.Object3D): Mesh[] {
  const seen = new Map<string, Mesh>();
  root.traverse((o) => {
    if (isMesh(o) && !seen.has(lookOf(o))) {
      seen.set(lookOf(o), specimenOf(o));
    }
  });
  return [...seen.values()];
}
