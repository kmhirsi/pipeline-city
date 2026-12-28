// One geometry for the merged parts of all servers that are the same to the byte: a rack of one kind of server holds the same card, board and fan wall many times.
// A server that goes disposes it: that frees the GPU's copy, and the next draw of another server sends it again (three does that).
import { BufferGeometry } from 'three';
import type * as threeTypes from 'three';
import { isMesh } from '@/core/render/three/nodes';

/** How many values of an array the key reads. */
const SAMPLES = 64;

type Values = threeTypes.TypedArray;

const isGeometry = (x: unknown): x is threeTypes.BufferGeometry => x instanceof BufferGeometry;

/** The arrays of a geometry by their names, its lower level's too (`lowOf`). */
function arraysOf(g: threeTypes.BufferGeometry, at = ''): [string, Values][] {
  const own = Object.entries(g.attributes).map(([name, a]): [string, Values] => [`${at}${name}`, a.array]),
    low: unknown = g.userData['low'];
  return [
    ...own,
    ...(g.index ? [[`${at}index`, g.index.array] satisfies [string, Values]] : []),
    ...(isGeometry(low) ? arraysOf(low, 'low.') : []),
  ];
}

/** The names, the lengths and some values: nearly always enough to tell two shapes apart. */
function keyOf(arrays: readonly [string, Values][]): string {
  return arrays
    .map(([name, a]) => {
      const step = Math.max(1, Math.floor(a.length / SAMPLES));
      let sum = 0;
      for (let i = 0; i < a.length; i += step) {
        sum = (sum * 31 + (a[i] ?? 0)) % 1e9;
      }
      return `${name}:${a.length}:${sum}`;
    })
    .join('|');
}

const same = (a: Values, b: Values): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** The geometries in use, by their key. */
const first = new Map<string, WeakRef<threeTypes.BufferGeometry>>();

/** The merged meshes on `part`, which nothing changes any more, take the geometry that the first part of their shape has. */
export function sameShapes(part: threeTypes.Object3D): void {
  for (const o of part.children) {
    if (!isMesh(o) || !o.geometry.hasAttribute('_pc')) {
      continue;
    }
    const mine = arraysOf(o.geometry),
      key = keyOf(mine),
      known = first.get(key)?.deref();
    if (known && arraysOf(known).every(([, a], i) => same(a, mine[i]?.[1] ?? a))) {
      o.geometry = known;
    } else {
      first.set(key, new WeakRef(o.geometry));
    }
  }
}
