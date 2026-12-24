// The desk chair's builders (chair3d.ts and its parts): the frame's soft boxes, rods and drums, and a surface through a grid of points for the
// upholstery and the moulded parts. All take millimetres in the chair's frame (y up from the floor, the sitter facing -z) and give room units.
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG, healNormals, place, rod, softBox } from '@/core/render/three/geometry';

/** Room units per millimetre (the room's metre is 18 700 units). */
export const MM = 18.7;
/** Millimetres of cloth a tile of the weave. */
const TILE = 130;

export type P2 = readonly [number, number];
type P3 = readonly [number, number, number];

/** The chair's two hard stuffs. */
export interface Frame {
  black: threeTypes.Material;
  steel: threeTypes.Material;
}

/** |c|^e, the sign kept: the superellipse's way round. */
export const sp = (c: number, e: number): number => Math.sign(c) * Math.abs(c) ** e;
/** 0 at `a`, 1 at `b`, eased between. */
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** `f` of the way from `a` to `b`. */
export const mix = (a: number, b: number, f: number): number => a * (1 - f) + b * f;

/** A soft box of `size` centred on `at`. */
export function slab(
  [x, y, z]: P3,
  [w, h, d]: P3,
  { m, radius = 8 }: { m: threeTypes.Material; radius?: number },
): Mesh {
  return softBox(
    { x: (x - w / 2) * MM, y: -(y + h / 2) * MM, w: w * MM, h: h * MM },
    (z - d / 2) * MM,
    (z + d / 2) * MM,
    m,
    radius * MM,
  );
}

/** A rod between two points. */
export const bar = (
  [a, b]: readonly [P3, P3],
  r: number,
  { m, sides = SEG.rod }: { m: threeTypes.Material; sides?: number },
): Mesh => rod({ a: [a[0] * MM, a[1] * MM, a[2] * MM], b: [b[0] * MM, b[1] * MM, b[2] * MM], r: r * MM, sides }, m);

/** A cylinder standing on `at`; `axis` x lays it along x (a wheel, a hinge) and z along z (a bolt's head), centred on `at`. */
export function can(
  [x, y, z]: P3,
  [r, h]: readonly [r: number, h: number],
  { m, axis = 'y', sides = SEG.post }: { m: threeTypes.Material; axis?: 'x' | 'y' | 'z'; sides?: number },
): Mesh {
  const o = new Mesh(new CylinderGeometry(r * MM, r * MM, h * MM, sides), m);
  if (axis === 'x') {
    o.rotation.z = Math.PI / 2;
  } else if (axis === 'z') {
    o.rotation.x = Math.PI / 2;
  }
  o.position.set(x * MM, (axis === 'y' ? y + h / 2 : y) * MM, z * MM);
  return place(o);
}

/** The triangles of a grid of `rows` by `cols` points, a row after a row: each faces the way its columns cross its rows. */
function quads(rows: number, cols: number): number[] {
  const index: number[] = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c,
        d = a + cols;
      index.push(a, a + 1, d, a + 1, d + 1, d);
    }
  }
  return index;
}

/** One normal for the points that share a place (a surface's closing line, a ring drawn in to a point): the light shows no join there. */
function weld(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    sums = new Map<string, Vector3>(),
    v = new Vector3();
  const key = (i: number) => `${Math.round(p.getX(i))},${Math.round(p.getY(i))},${Math.round(p.getZ(i))}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    sums.set(k, (sums.get(k) ?? new Vector3()).add(v.fromBufferAttribute(n, i)));
  }
  for (let i = 0; i < p.count; i++) {
    v.copy(sums.get(key(i)) ?? v.fromBufferAttribute(n, i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A point of a surface: its place, and its place on the cloth (default its x and y). */
interface Stitch {
  p: P3;
  uv?: P2;
}

/**
 * A surface through a grid of points, lit as one piece: `at` gives the point of each row and column. It faces the way its columns cross
 * its rows. A surface that closes on itself gives its first column again as its last.
 */
export function surface<R, C>(rows: readonly R[], cols: readonly C[], at: (row: R, col: C) => Stitch): BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [];
  for (const row of rows) {
    for (const col of cols) {
      const { p, uv: [u, v] = [p[0], p[1]] } = at(row, col);
      pos.push(p[0] * MM, p[1] * MM, p[2] * MM);
      uv.push(u / TILE, v / TILE);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(quads(rows.length, cols.length));
  g.computeVertexNormals();
  // (a row drawn in to a point whose normals cancel takes the next row's: a zero normal turns the frame black)
  return healNormals(weld(g), cols.length);
}
