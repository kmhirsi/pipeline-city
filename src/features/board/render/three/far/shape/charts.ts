// The body's surface cut in flat pieces (docs/render/farpc.md "The picture"): what each shows, and its rectangle in the atlas.
import { at, axisOf, LOOK, sides, signOf, wayAt } from './types';
import type * as types from './types';
import { Joined } from './joined';
import { wayOf } from './soup';
import type * as planTypes from './plan';
import type * as soupTypes from './soup';
import type * as simplifyTypes from './simplify';

/** A flat piece before it has its place: its triangles (corners by number in `xyz`), and what it is cut from. */
export interface Piece {
  way: types.Way;
  xyz: ArrayLike<number>;
  tris: number[];
  /** The bodies that its picture shows whole; what lies on them comes by its place (`shots`). */
  own: readonly soupTypes.Body[];
  lamp: number;
  /** It shares its picture with no other. */
  alone?: boolean;
  look: types.Look;
  rotor: number;
  /** Its ends on the side axes and along its way. */
  u: [number, number];
  v: [number, number];
  z: [number, number];
}

/** A picture is taken from this far under its face at the least. */
export const UNDER = 60;
/** A box less deep than this is a tray, and its floor is in the picture (the bracket of a card: without it the room shows through). */
const TRAY = 400;
/** A piece that fills less of its rectangle than this is cut in two. */
const FILL = 0.3,
  LEAST = 6;
/** The ends of a piece on its own axes. */
function measure(p: Omit<Piece, 'u' | 'v' | 'z'>): Piece {
  const [a, b] = sides(p.way),
    c = axisOf(p.way),
    out: Piece = { ...p, u: [Infinity, -Infinity], v: [Infinity, -Infinity], z: [Infinity, -Infinity] };
  for (const i of p.tris) {
    for (const [ends, axis] of [
      [out.u, a],
      [out.v, b],
      [out.z, c],
    ] as const) {
      const x = at(p.xyz, 3 * i + axis);
      ends[0] = Math.min(ends[0], x);
      ends[1] = Math.max(ends[1], x);
    }
  }
  return out;
}

/** The share of its rectangle that a piece fills. */
function filled(p: Piece): number {
  const [a, b] = sides(p.way);
  let area = 0;
  for (let t = 0; t < p.tris.length; t += 3) {
    const [i, j, k] = [3 * at(p.tris, t), 3 * at(p.tris, t + 1), 3 * at(p.tris, t + 2)];
    area += Math.abs(
      (at(p.xyz, j + a) - at(p.xyz, i + a)) * (at(p.xyz, k + b) - at(p.xyz, i + b)) -
        (at(p.xyz, k + a) - at(p.xyz, i + a)) * (at(p.xyz, j + b) - at(p.xyz, i + b)),
    );
  }
  return area / 2 / Math.max(1, (p.u[1] - p.u[0]) * (p.v[1] - p.v[0]));
}

/** A piece that leaves most of its rectangle empty (a bent hose) as two, and those as two. */
function split(p: Piece): Piece[] {
  if (p.tris.length < 3 * LEAST || filled(p) > FILL) {
    return [p];
  }
  const [a, b] = sides(p.way),
    axis = p.u[1] - p.u[0] > p.v[1] - p.v[0] ? a : b,
    mid = (t: number): number =>
      at(p.xyz, 3 * at(p.tris, 3 * t) + axis) +
      at(p.xyz, 3 * at(p.tris, 3 * t + 1) + axis) +
      at(p.xyz, 3 * at(p.tris, 3 * t + 2) + axis),
    order = Array.from({ length: p.tris.length / 3 }, (_, t) => t).toSorted((s, t) => mid(s) - mid(t)),
    half = order.length >> 1;
  return [order.slice(0, half), order.slice(half)].flatMap((ts) =>
    split(measure({ ...p, tris: ts.flatMap((t) => p.tris.slice(3 * t, 3 * t + 3)) })),
  );
}

/** A box shows the holes of its picture; a light has none, and a stack of fins is taken as whole. */
function lookOf(b: soupTypes.Body, shut: boolean): types.Look {
  if (b.fins) {
    return LOOK.fins;
  }
  return shut ? LOOK.whole : LOOK.cut;
}

/** The faces of the boxes as pieces, two triangles each. */
export function boxPieces(faces: readonly planTypes.Face[], parts: readonly types.ShapePart[]): Piece[] {
  return faces.map((f) => {
    const [a, b] = sides(f.way),
      c = axisOf(f.way),
      xyz: number[] = [];
    for (const [u, v] of [
      [f.u0, f.v0],
      [f.u1, f.v0],
      [f.u1, f.v1],
      [f.u0, f.v1],
    ] as const) {
      const p = [0, 0, 0];
      p[a] = u;
      p[b] = v;
      p[c] = f.plane;
      xyz.push(...p);
    }
    const own = [f.body],
      lamp = parts[f.body.part]?.lamp ?? 0,
      base = {
        way: f.way,
        xyz,
        tris: [0, 1, 2, 0, 2, 3],
        own,
        look: lookOf(f.body, f.shut),
        rotor: 0,
        lamp,
        alone: f.light,
      } as const,
      piece = measure({ ...base, tris: [...base.tris] }),
      // (what is deep in the body shows through its gaps: the fins of a sink; a tray shows its floor)
      under = f.deep < TRAY ? f.deep : Math.max(0, f.deep * 0.6 - UNDER);
    piece.z = signOf(f.way) > 0 ? [f.plane - under, f.plane] : [f.plane, f.plane + under];
    return piece;
  });
}

/** A simplified body as pieces: triangles that touch and look one way. */
export function finePieces(m: simplifyTypes.Mesh, own: readonly soupTypes.Body[]): Piece[] {
  const n = m.tri.length / 3,
    ways = new Uint8Array(n),
    sets = new Joined(6 * (m.xyz.length / 3));
  for (let t = 0; t < n; t++) {
    ways[t] = wayOf(normal(m, t));
    const [i, j, k] = [0, 1, 2].map((c) => 6 * at(m.tri, 3 * t + c) + at(ways, t));
    sets.join(i ?? 0, j ?? 0);
    sets.join(i ?? 0, k ?? 0);
  }
  const by = new Map<number, Omit<Piece, 'u' | 'v' | 'z'>>();
  for (let t = 0; t < n; t++) {
    const way = wayOf(normal(m, t)),
      root = sets.root(6 * at(m.tri, 3 * t) + way),
      piece = by.get(root) ?? { way, xyz: m.xyz, tris: [], own, lamp: 0, look: LOOK.whole, rotor: 0 };
    by.set(root, piece);
    piece.tris.push(at(m.tri, 3 * t), at(m.tri, 3 * t + 1), at(m.tri, 3 * t + 2));
  }
  return [...by.values()].flatMap((p) => split(measure(p)));
}

function normal({ xyz, tri }: simplifyTypes.Mesh, t: number): [number, number, number] {
  const e = (c: number, a: number): number => at(xyz, 3 * at(tri, 3 * t + c) + a) - at(xyz, 3 * at(tri, 3 * t) + a);
  return [
    e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1),
    e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2),
    e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0),
  ];
}

/** How far round its middle a swatch looks, in radii: a pattern gives its mean colour. */
const WIDE = 6;

/** The place on a mesh to take a colour from: the middle of the circle in its largest triangle, that circle's radius, and the way it looks. */
function sample(m: simplifyTypes.Mesh): { mid: number[]; radius: number; way: types.Way } {
  let best: { mid: number[]; radius: number; way: types.Way } = { mid: [0, 0, 0], radius: 0, way: 4 };
  for (let t = 0; 3 * t < m.tri.length; t++) {
    const p = [0, 1, 2].map((c) => [0, 1, 2].map((a) => at(m.xyz, 3 * at(m.tri, 3 * t + c) + a))),
      far = (i: number, j: number): number => Math.hypot(...[0, 1, 2].map((a) => (p[i]?.[a] ?? 0) - (p[j]?.[a] ?? 0))),
      len = [far(1, 2), far(2, 0), far(0, 1)],
      round = at(len, 0) + at(len, 1) + at(len, 2),
      n = normal(m, t),
      radius = Math.hypot(...n) / Math.max(1e-6, round);
    if (radius > best.radius) {
      const part = (c: number, a: number): number => (at(len, c) * (p[c]?.[a] ?? 0)) / round,
        mid = [0, 1, 2].map((a) => part(0, a) + part(1, a) + part(2, a));
      best = { mid, radius, way: wayOf(n) };
    }
  }
  return best;
}

/** A thin bent body (a cable, a hose) as one piece of one colour: at its width a picture of it is a few pixels, and its many bends would take most of the atlas. */
export function swatchPiece(m: simplifyTypes.Mesh, own: readonly soupTypes.Body[]): Piece {
  const { mid, radius, way } = sample(m),
    [a, b] = sides(way),
    ends = (x: number): [number, number] => [x - radius * WIDE, x + radius * WIDE],
    z = at(mid, axisOf(way));
  return {
    way,
    xyz: m.xyz,
    tris: [...m.tri],
    own,
    lamp: 0,
    look: LOOK.swatch,
    rotor: 0,
    u: ends(at(mid, a)),
    v: ends(at(mid, b)),
    z: [z - radius * WIDE, z + radius],
  };
}

/** A rotor as two round pictures of its blades, before and behind. */
export function rotorPieces(bodies: readonly soupTypes.Body[], rotor: types.ShapeRotor, nth: number): Piece[] {
  if (bodies.length === 0) {
    return [];
  }
  const a = axisOf(rotor.way),
    lo = Math.min(...bodies.map((b) => at(b.lo, a))),
    hi = Math.max(...bodies.map((b) => at(b.hi, a))),
    [p, q] = [(a + 1) % 3, (a + 2) % 3],
    reach = Math.max(
      ...bodies.flatMap((b) => [p, q].flatMap((k) => [at(rotor.mid, k) - at(b.lo, k), at(b.hi, k) - at(rotor.mid, k)])),
    );
  return [false, true].map((low) => {
    const way = wayAt(a, low),
      [r, s] = sides(way),
      xyz: number[] = [];
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const c = [0, 0, 0];
      c[r] = at(rotor.mid, r) + u * reach;
      c[s] = at(rotor.mid, s) + v * reach;
      c[a] = signOf(way) > 0 ? hi : lo;
      xyz.push(...c);
    }
    const piece = measure({ way, xyz, tris: [0, 1, 2, 0, 2, 3], own: bodies, lamp: 0, look: LOOK.cut, rotor: nth + 1 });
    piece.z = [lo, hi];
    return piece;
  });
}
