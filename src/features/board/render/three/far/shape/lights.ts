// The small lights and the lit rings of the far PC (docs/render/farpc.md "The shape"): in a picture they would mix with what they lie on, so each keeps a shape of
// its own.
import { at, axisOf, signOf, WAYS } from './types';
import type * as types from './types';
import type * as simplifyTypes from './simplify';
import type * as soupTypes from './soup';

type Body = soupTypes.Body;
type Mesh = simplifyTypes.Mesh;

const size = (b: Body, a: number): number => at(b.hi, a) - at(b.lo, a);

/** A light smaller than this on all sides is a spark: one face, on the way to the player unless another is this many times as large. */
const SPARK = 170,
  SIDEWAYS = 1.5;
/** A spark on a box, or this deep in it at the most, lies this far over it. */
const OVER = 6,
  DEEP = 110;

export const isSpark = (b: Body): boolean => Math.max(size(b, 0), size(b, 1), size(b, 2)) < SPARK;

/** Where the one face of a spark lies; `host`: the box it lies on. */
export function sparkAt(b: Body, host: Body | undefined): { way: types.Way; plane: number } {
  let way: types.Way = 4;
  for (const w of WAYS) {
    way = at(b.ways, w) > SIDEWAYS * at(b.ways, way) ? w : way;
  }
  const a = axisOf(way),
    ends = signOf(way) > 0 ? 'hi' : 'lo',
    own = signOf(way) * at(b[ends], a),
    over = host ? signOf(way) * at(host[ends], a) + OVER : own;
  return { way, plane: signOf(way) * (over - own < DEEP ? Math.max(own, over) : own) };
}

/** A ring is as wide as it is long to this share, and this much thinner; its corners keep this share of its radius from the middle, and it covers less than this of its box. */
const ROUND = 0.8,
  THIN = 0.3,
  HOLE = 0.6,
  OPEN = 0.5;

/** The axis of a ring: the one that it is thinnest on. */
function axleOf(b: Body): number {
  const all = [size(b, 0), size(b, 1), size(b, 2)];
  return all.indexOf(Math.min(...all));
}

/** The middle of a body on its two axes across `a`, and how near to it and how far from it its corners are. */
function reach(soup: Pick<soupTypes.Soup, 'xyz' | 'tri'>, b: Body, a: number): { near: number; far: number } {
  const [p, q] = [(a + 1) % 3, (a + 2) % 3],
    mid = (k: number): number => (at(b.lo, k) + at(b.hi, k)) / 2;
  let near = Infinity,
    far = 0;
  for (const t of b.tris) {
    for (let c = 0; c < 3; c++) {
      const v = 3 * at(soup.tri, 3 * t + c),
        d = Math.hypot(at(soup.xyz, v + p) - mid(p), at(soup.xyz, v + q) - mid(q));
      near = Math.min(near, d);
      far = Math.max(far, d);
    }
  }
  return { near, far };
}

/** Is the light a ring? */
export function isHoop(soup: Pick<soupTypes.Soup, 'xyz' | 'tri'>, b: Body): boolean {
  const a = axleOf(b),
    [u, v] = [size(b, (a + 1) % 3), size(b, (a + 2) % 3)];
  if (Math.min(u, v) < ROUND * Math.max(u, v) || size(b, a) > THIN * Math.min(u, v)) {
    return false;
  }
  const { near, far } = reach(soup, b, a);
  return near > HOLE * far && Math.max(at(b.ways, 2 * a), at(b.ways, 2 * a + 1)) < OPEN * u * v;
}

/** A ring with more triangles than this is made anew with fewer: so many sides, by its radius. */
const MANY = 128,
  WIDE = 600,
  ROUGH = 12,
  FINE = 24;

/** A ring all at one radius to this share is a band in a groove. With fewer triangles its neighbours fill the groove, so it stands out of it by this much. The lip over it hides some
 * of it, more from straight ahead: the band is wider at that end by the lip's width, which hides as much from each side. */
const BAND = 0.99,
  PROUD = 1.045,
  LIP = 0.008;

/** The triangles of a body as a mesh of their own. */
export function meshOfBody({ xyz, tri }: Pick<soupTypes.Soup, 'xyz' | 'tri'>, b: Body): Mesh {
  const ids = new Map<number, number>(),
    out: number[] = [],
    list = b.tris.flatMap((t) =>
      [0, 1, 2].map((c) => {
        const v = at(tri, 3 * t + c),
          had = ids.get(v);
        if (had !== undefined) {
          return had;
        }
        ids.set(v, ids.size);
        out.push(at(xyz, 3 * v), at(xyz, 3 * v + 1), at(xyz, 3 * v + 2));
        return ids.size - 1;
      }),
    );
  return { xyz: Float64Array.from(out), tri: Int32Array.from(list) };
}

/** A lit ring: its own triangles if they are few, or a tube of four sides as wide. */
export function hoopMesh(soup: Pick<soupTypes.Soup, 'xyz' | 'tri'>, b: Body): Mesh {
  const a = axleOf(b),
    [p, q] = [(a + 1) % 3, (a + 2) % 3],
    { near, far } = reach(soup, b, a),
    mid = (k: number): number => (at(b.lo, k) + at(b.hi, k)) / 2;
  if (b.tris.length <= MANY) {
    const m = meshOfBody(soup, b),
      out = (i: number): number => (at(m.xyz, i - (i % 3) + a) > mid(a) ? PROUD : PROUD - LIP),
      stood = m.xyz.map((x, i) => (i % 3 === a ? x : mid(i % 3) + (x - mid(i % 3)) * out(i)));
    return near > BAND * far ? { ...m, xyz: stood } : m;
  }
  const n = far > WIDE ? FINE : ROUGH,
    ring = [
      [near, 0],
      [(near + far) / 2, -size(b, a) / 2],
      [far, 0],
      [(near + far) / 2, size(b, a) / 2],
    ] as const,
    xyz: number[] = [],
    tri: number[] = [];
  for (let i = 0; i < n; i++) {
    const [c, s] = [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)];
    for (const [k, [r, h]] of ring.entries()) {
      const v = [0, 0, 0],
        [here, next, up, over] = [
          4 * i + k,
          4 * ((i + 1) % n) + k,
          4 * i + ((k + 1) % 4),
          4 * ((i + 1) % n) + ((k + 1) % 4),
        ];
      v[p] = mid(p) + r * c;
      v[q] = mid(q) + r * s;
      v[a] = mid(a) + h;
      xyz.push(...v);
      tri.push(here, next, up, next, over, up);
    }
  }
  return { xyz: Float64Array.from(xyz), tri: Int32Array.from(tri) };
}
