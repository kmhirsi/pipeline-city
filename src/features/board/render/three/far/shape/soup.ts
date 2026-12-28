// The machine's triangles as bodies (docs/render/farpc.md "The shape"): what hangs together in one part is one body, with its box, its area and its ways.
import { Joined } from './joined';
import { at, wayAt } from './types';
import type * as types from './types';
import { Welder } from './weld';

/** All triangles in the machine's space. */
export interface Soup {
  /** The welded corners, three numbers each. */
  xyz: Float32Array;
  /** Three corners a triangle. */
  tri: Uint32Array;
  /** Of each triangle: its part, the part's copy, its first corner in the part, and its body. */
  part: Uint16Array;
  copy: Uint16Array;
  from: Uint32Array;
  body: Uint32Array;
  bodies: Body[];
}

export interface Body {
  id: number;
  part: number;
  copy: number;
  lo: [number, number, number];
  hi: [number, number, number];
  area: number;
  /** The area that looks each way (`Way`). */
  ways: number[];
  /** Its triangles. */
  tris: number[];
  /** It is a stack of fins: a box with a picture of them. */
  fins?: readonly Body[];
  /** It crosses others like it (a fin of a round cooler): a box of its own would lie in theirs. */
  crossed?: boolean;
}

/** Where the reader stands in the arrays it fills. */
interface Fill {
  soup: Omit<Soup, 'bodies' | 'body'>;
  corners: number;
  tris: number;
}

/** Does the matrix mirror? */
const turned = (m: Float32Array): boolean =>
  at(m, 0) * (at(m, 5) * at(m, 10) - at(m, 6) * at(m, 9)) -
    at(m, 4) * (at(m, 1) * at(m, 10) - at(m, 2) * at(m, 9)) +
    at(m, 8) * (at(m, 1) * at(m, 6) - at(m, 2) * at(m, 5)) <
  0;

/** Reads the triangles of one place of a part. */
function readCopy(f: Fill, p: types.ShapePart, ids: { part: number; copy: number }): void {
  const { soup } = f,
    m = p.at.subarray(16 * ids.copy, 16 * ids.copy + 16),
    welder = new Welder(soup.xyz, p.count),
    c = [0, 0, 0],
    // (a mirrored copy's triangles run the other way round)
    order = turned(m) ? [0, 2, 1] : [0, 1, 2];
  for (let i = p.start; i + 2 < p.start + p.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = 3 * (p.index ? at(p.index, i + k) : i + k),
        x = at(p.pos, v),
        y = at(p.pos, v + 1),
        z = at(p.pos, v + 2);
      const got = welder.corner(
        [
          at(m, 0) * x + at(m, 4) * y + at(m, 8) * z + at(m, 12),
          at(m, 1) * x + at(m, 5) * y + at(m, 9) * z + at(m, 13),
          at(m, 2) * x + at(m, 6) * y + at(m, 10) * z + at(m, 14),
        ],
        f.corners,
      );
      if (got === f.corners) {
        f.corners++;
      }
      c[order[k] ?? k] = got;
    }
    // (a triangle of no area shows nothing)
    if (c[0] !== c[1] && c[1] !== c[2] && c[0] !== c[2]) {
      soup.tri.set(c, 3 * f.tris);
      soup.part[f.tris] = ids.part;
      soup.copy[f.tris] = ids.copy;
      soup.from[f.tris] = i;
      f.tris++;
    }
  }
}

const newBody = (id: number, { part, copy }: { part: number; copy: number }): Body => ({
  id,
  part,
  copy,
  lo: [Infinity, Infinity, Infinity],
  hi: [-Infinity, -Infinity, -Infinity],
  area: 0,
  ways: [0, 0, 0, 0, 0, 0],
  tris: [],
});

const N: [number, number, number] = [0, 0, 0];
/** Twice the area of the triangle `t` on each axis plane, signed by the way it looks (the normal's length is twice its area). */
export function normalOf({ xyz, tri }: Pick<Soup, 'xyz' | 'tri'>, t: number): [number, number, number] {
  const a = 3 * at(tri, 3 * t),
    b = 3 * at(tri, 3 * t + 1),
    c = 3 * at(tri, 3 * t + 2);
  const ux = at(xyz, b) - at(xyz, a),
    uy = at(xyz, b + 1) - at(xyz, a + 1),
    uz = at(xyz, b + 2) - at(xyz, a + 2),
    vx = at(xyz, c) - at(xyz, a),
    vy = at(xyz, c + 1) - at(xyz, a + 1),
    vz = at(xyz, c + 2) - at(xyz, a + 2);
  N[0] = uy * vz - uz * vy;
  N[1] = uz * vx - ux * vz;
  N[2] = ux * vy - uy * vx;
  return N;
}

/** The way a normal looks most. */
export function wayOf(n: readonly [number, number, number]): types.Way {
  const x = Math.abs(n[0]),
    y = Math.abs(n[1]),
    z = Math.abs(n[2]),
    yz = y >= z ? 1 : 2,
    a = x >= y && x >= z ? 0 : yz;
  return wayAt(a, at(n, a) < 0);
}

/** Puts a triangle in its body: its box, its area, the ways it looks. */
function take(s: Omit<Soup, 'bodies' | 'body'>, b: Body, t: number): void {
  b.tris.push(t);
  for (let k = 0; k < 3; k++) {
    const v = 3 * at(s.tri, 3 * t + k);
    for (let a = 0; a < 3; a++) {
      const p = at(s.xyz, v + a);
      b.lo[a] = Math.min(b.lo[a] ?? p, p);
      b.hi[a] = Math.max(b.hi[a] ?? p, p);
    }
  }
  const n = normalOf(s, t);
  b.area += Math.hypot(n[0], n[1], n[2]) / 2;
  for (let a = 0; a < 3; a++) {
    const v = at(n, a) / 2,
      w = 2 * a + (v < 0 ? 1 : 0);
    b.ways[w] = at(b.ways, w) + Math.abs(v);
  }
}

/** All triangles of the machine and its bodies. */
export function soupOf(parts: readonly types.ShapePart[]): Soup {
  let most = 0;
  for (const p of parts) {
    most += Math.floor(p.count / 3) * (p.at.length / 16);
  }
  const soup = {
    xyz: new Float32Array(9 * most),
    tri: new Uint32Array(3 * most),
    part: new Uint16Array(most),
    copy: new Uint16Array(most),
    from: new Uint32Array(most),
  };
  const f: Fill = { soup, corners: 0, tris: 0 };
  for (const [part, p] of parts.entries()) {
    for (let copy = 0; copy < p.at.length / 16; copy++) {
      readCopy(f, p, { part, copy });
    }
  }
  const sets = new Joined(f.corners);
  for (let t = 0; t < f.tris; t++) {
    sets.join(at(soup.tri, 3 * t), at(soup.tri, 3 * t + 1));
    sets.join(at(soup.tri, 3 * t), at(soup.tri, 3 * t + 2));
  }
  const ids = new Int32Array(f.corners).fill(-1),
    body = new Uint32Array(f.tris),
    bodies: Body[] = [];
  for (let t = 0; t < f.tris; t++) {
    const r = sets.root(at(soup.tri, 3 * t));
    if (at(ids, r) < 0) {
      ids[r] = bodies.length;
      bodies.push(newBody(bodies.length, { part: at(soup.part, t), copy: at(soup.copy, t) }));
    }
    const id = at(ids, r),
      b = bodies[id];
    body[t] = id;
    if (b) {
      take(soup, b, t);
    }
  }
  return {
    ...soup,
    xyz: soup.xyz.subarray(0, 3 * f.corners),
    tri: soup.tri.subarray(0, 3 * f.tris),
    body,
    bodies,
  };
}
