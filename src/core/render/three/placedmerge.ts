// Many geometries, each placed by a matrix and painted with its material, as one (palettemesh.ts). The usual ones are written straight into the arrays of the
// result: a copy of each, then one with no index, then the merge cost seconds of the page's start. The result is the same to the last bit.
import { BufferAttribute, BufferGeometry, Matrix3 } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A geometry, where it stands, and the material whose colour, roughness and metalness its vertices take. */
export interface PlacedShape {
  shape: threeTypes.BufferGeometry;
  at: threeTypes.Matrix4;
  paint: Pick<threeTypes.MeshStandardMaterial, 'color' | 'roughness' | 'metalness'>;
}

/** Gives each vertex of `x` the material's colour, roughness and metalness (`_pc`, `_prm`: what a palette material reads). */
export function painted(x: threeTypes.BufferGeometry, m: PlacedShape['paint']): threeTypes.BufferGeometry {
  const { count } = x.getAttribute('position'),
    pc = new Float32Array(3 * count),
    prm = new Float32Array(2 * count);
  paint({ pc, prm }, m, { from: 0, count });
  x.setAttribute('_pc', new BufferAttribute(pc, 3));
  x.setAttribute('_prm', new BufferAttribute(prm, 2));
  return x;
}

interface Run {
  from: number;
  count: number;
}

function paint(
  { pc, prm }: { pc: Float32Array; prm: Float32Array },
  { color: c, roughness, metalness }: PlacedShape['paint'],
  { from, count }: Run,
): void {
  for (let i = from; i < from + count; i++) {
    pc[3 * i] = c.r;
    pc[3 * i + 1] = c.g;
    pc[3 * i + 2] = c.b;
    prm[2 * i] = roughness;
    prm[2 * i + 1] = metalness;
  }
}

/** The slow way, for the shapes that `plain` has none of: a copy of each. */
function copied(shapes: readonly PlacedShape[]): threeTypes.BufferGeometry | null {
  // (the copies are temporary: `mergeGeometries` copies their data, so each is freed once it has merged, the null result too)
  const temps: threeTypes.BufferGeometry[] = [];
  const copies = shapes.map(({ shape, at, paint: m }) => {
    let x = shape.clone().applyMatrix4(at);
    temps.push(x);
    if (x.index) {
      x = x.toNonIndexed();
      temps.push(x);
    }
    x.clearGroups();
    return painted(x, m);
  });
  const g = mergeGeometries(copies, false);
  for (const t of temps) {
    t.dispose();
  }
  return g;
}

/** What the vertices take from their material, and not from their shape. */
const PAINT: ReadonlySet<string> = new Set(['_pc', '_prm']);
/** What a matrix moves and this file does not. */
const MOVED: ReadonlySet<string> = new Set(['tangent']);

type Floats = threeTypes.BufferAttribute & { array: Float32Array };
const isFloats = (a: unknown): a is Floats =>
  a instanceof BufferAttribute && a.array instanceof Float32Array && !a.normalized;

/** The attributes that every shape has, as plain floats of one size. Null: the shapes are not all so. */
function plain(shapes: readonly PlacedShape[]): Map<string, number> | null {
  const [first] = shapes;
  if (!first) {
    return null;
  }
  const sizes = new Map(Object.entries(first.shape.attributes).map(([k, a]) => [k, a.itemSize]));
  const fits = shapes.every(({ shape }) => {
    const own = Object.entries(shape.attributes);
    return (
      own.length === sizes.size &&
      Object.keys(shape.morphAttributes).length === 0 &&
      own.every(([k, a]) => isFloats(a) && a.itemSize === sizes.get(k) && !MOVED.has(k))
    );
  });
  return fits && sizes.get('position') === 3 ? sizes : null;
}

/** `a` as points, moved by `at`. */
function points({ array: a }: Floats, { elements: e }: threeTypes.Matrix4): Float32Array {
  const out = new Float32Array(a.length),
    [e0, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e13, e14, e15] = e;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i] ?? 0,
      y = a[i + 1] ?? 0,
      z = a[i + 2] ?? 0,
      w = 1 / (e3 * x + e7 * y + e11 * z + e15);
    out[i] = (e0 * x + e4 * y + e8 * z + e12) * w;
    out[i + 1] = (e1 * x + e5 * y + e9 * z + e13) * w;
    out[i + 2] = (e2 * x + e6 * y + e10 * z + e14) * w;
  }
  return out;
}

const NORMAL = new Matrix3();
/** `a` as normals, turned by `at`. */
function normals({ array: a }: Floats, at: threeTypes.Matrix4): Float32Array {
  const out = new Float32Array(a.length),
    [e0, e1, e2, e3, e4, e5, e6, e7, e8] = NORMAL.getNormalMatrix(at).elements;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i] ?? 0,
      y = a[i + 1] ?? 0,
      z = a[i + 2] ?? 0,
      p = e0 * x + e3 * y + e6 * z,
      q = e1 * x + e4 * y + e7 * z,
      r = e2 * x + e5 * y + e8 * z,
      sq = p * p + q * q + r * r,
      k = 1 / (Math.sqrt(sq) || 1);
    out[i] = p * k;
    out[i + 1] = q * k;
    out[i + 2] = r * k;
  }
  return out;
}

/** The values of the attribute `name` of a shape where it stands, by its own vertices. */
function placed({ shape, at }: PlacedShape, name: string): Float32Array | null {
  const a: unknown = shape.attributes[name];
  if (!isFloats(a)) {
    return null;
  }
  if (name === 'position') {
    return points(a, at);
  }
  return name === 'normal' ? normals(a, at) : a.array;
}

/** Writes `from` in `out` from the vertex `start` on, with no index: `size` values a vertex. */
function spread(
  out: Float32Array,
  from: Float32Array,
  { index, start, size }: { index: Iterable<number> | null; start: number; size: number },
): void {
  if (!index) {
    out.set(from, start * size);
    return;
  }
  let to = start * size;
  for (const v of index) {
    const at = v * size;
    for (let j = 0; j < size; j++) {
      out[to++] = from[at + j] ?? 0;
    }
  }
}

/** The shapes, placed and painted, as one geometry (unindexed, no groups). Null: they do not merge. */
export function placedMerge(shapes: readonly PlacedShape[]): threeTypes.BufferGeometry | null {
  const sizes = plain(shapes);
  if (!sizes) {
    return copied(shapes);
  }
  const counts = shapes.map(({ shape: g }) => g.index?.count ?? g.attributes['position']?.count ?? 0),
    all = counts.reduce((a, b) => a + b, 0),
    out = new BufferGeometry(),
    pc = new Float32Array(3 * all),
    prm = new Float32Array(2 * all);
  for (const [name, size] of sizes) {
    if (PAINT.has(name)) {
      out.setAttribute(name, new BufferAttribute(name === '_pc' ? pc : prm, size));
      continue;
    }
    const into = new Float32Array(size * all);
    let start = 0;
    for (const [i, s] of shapes.entries()) {
      const from = placed(s, name);
      if (from) {
        spread(into, from, { index: s.shape.index?.array ?? null, start, size });
      }
      start += counts[i] ?? 0;
    }
    out.setAttribute(name, new BufferAttribute(into, size));
  }
  let from = 0;
  for (const [i, s] of shapes.entries()) {
    const count = counts[i] ?? 0;
    paint({ pc, prm }, s.paint, { from, count });
    from += count;
  }
  out.setAttribute('_pc', new BufferAttribute(pc, 3));
  out.setAttribute('_prm', new BufferAttribute(prm, 2));
  return out;
}
