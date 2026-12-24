// The backpack's cut (backpack3d.ts): its pattern in millimetres as its maker lays it out, and the cloth builders that take the pattern to a
// mesh. The pattern: an arch outline seen from the front, a front panel that swells out past its seam, a gusset from that seam back to the
// back panel's. `drape` then sets the cut pack down as it stands: half empty, slumped. Pattern frame: x across, y up from the base, z out of
// the front. The builders give room units.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { healNormals } from '@/core/render/three/geometry';

/** Room units per millimetre. */
const MM = 18.7;
/** Millimetres of cloth a tile of the weave. */
const TILE = 130;

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** An outline seen from the front: its middle, its half width, and above and below the middle its half height and its roundness (1 an ellipse, toward 0 a box). */
interface Arch {
  x: number;
  y: number;
  a: number;
  up: P2;
  down: P2;
}

/**
 * The pack as cut: its height, the depth of the back panel's seam and of the front panel's, how far the front panel swells past its seam
 * and the back panel past its own, the height the base cloth ends at.
 */
export const CUT = { h: 405, back: -44, seam: 40, full: 32, pad: 7, base: 72 } as const;
/** The pack's outline (a box with round corners under an arch) and its front pocket's. */
export const BODY: Arch = { x: 0, y: 160, a: 132, up: [CUT.h - 160, 0.72], down: [160, 0.4] };
export const POCKET: Arch = { x: 0, y: 150, a: 88, up: [70, 0.3], down: [66, 0.42] };

/** |c|^e, the sign kept: the superellipse's way round. */
const sp = (c: number, e: number): number => Math.sign(c) * Math.abs(c) ** e;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** `f` of the way from `a` to `b`: exactly `a` at 0 and `b` at 1. */
export const mix = (a: number, b: number, f: number): number => a * (1 - f) + b * f;

/** The outline's point at `t` round it (0 at its east end, π/2 its top). */
export function rim(o: Arch, t: number): P2 {
  const s = Math.sin(t),
    [h, e] = s >= 0 ? o.up : o.down;
  return [o.x + o.a * sp(Math.cos(t), e), o.y + h * sp(s, e)];
}

/** The `t` at which the outline's east half is at the height `y`. */
export function level(o: Arch, y: number): number {
  const [h, e] = y >= o.y ? o.up : o.down;
  return Math.asin(sp((y - o.y) / h, 1 / e));
}

/** How far out of the outline's middle (x, y) is: 0 there, 1 on the outline. */
function reach(o: Arch, x: number, y: number): number {
  const [h, e] = y >= o.y ? o.up : o.down;
  return (Math.abs((x - o.x) / o.a) ** (2 / e) + Math.abs((y - o.y) / h) ** (2 / e)) ** (e / 2);
}

/** A panel's swell inside its outline, 0 to 1: none on the seam, a round shoulder, then nearly flat (`n`: how square the shoulder). */
const swell = (o: Arch, [x, y]: P2, n: number): number => Math.sqrt(1 - Math.min(1, reach(o, x, y)) ** n);

/** The depth of the front panel, of the back panel and of the front pocket's cloth at (x, y). The pocket is fuller low down. */
export const frontZ = (x: number, y: number): number => CUT.seam + CUT.full * swell(BODY, [x, y], 5);
export const backZ = (x: number, y: number): number => CUT.back - CUT.pad * swell(BODY, [x, y], 8);
export const pocketZ = (x: number, y: number): number =>
  frontZ(x, y) + (15 + (5 * (POCKET.y - y)) / POCKET.down[0]) * swell(POCKET, [x, y], 4);

/**
 * The slump: how far the pack leans back a millimetre of height; how far its top drops, nods forward and goes aside; how much deeper its
 * belly is and how much thinner its top; the depth of the front's creases and of the fold across it, and the fold's height.
 */
const SLUMP = { lean: 0.1, drop: 24, nod: 14, aside: 14, belly: 0.32, thin: 0.42, crease: 6, fold: 14, foldAt: 250 };

/** The cut pack's point `p` as the pack stands, slumped (mm). Its base stays flat on the floor. */
function drape([x, y, z]: P3): P3 {
  const k = y / CUT.h,
    flop = smooth(0.45, 1, k) ** 2,
    fore = smooth(CUT.back, CUT.seam, z),
    fold = Math.exp(-(((y - SLUMP.foldAt - 0.14 * x) / 30) ** 2));
  // the load sinks: the base spreads and the front bellies out low down, the top draws in and goes thin, pinched at the fold; the edges wander
  const wide = 1.06 - 0.14 * k * k - 0.05 * fold + 0.022 * Math.sin(y / 36 + 2.1 + 1.7 * smooth(-40, 40, x)),
    deep = 1 + SLUMP.belly * Math.exp(-(((k - 0.22) / 0.2) ** 2)) - SLUMP.thin * smooth(0.5, 1, k);
  // the front's cloth: long soft creases, and a fold across it where the top gives way
  const crease = SLUMP.crease * Math.sin(x / 31 + 1.3) * Math.sin(y / 47 + 0.6) - SLUMP.fold * fold;
  // (the top drops more on its east shoulder, the way it goes aside)
  return [
    x * wide + SLUMP.aside * flop,
    y - SLUMP.drop * flop * (1 + x / 330),
    CUT.back + (z - CUT.back) * deep - SLUMP.lean * y + SLUMP.nod * flop + fore * crease,
  ];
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

/** One normal for the points that share a place (a sheet's closing line, a strap's first and last corner): the light shows no join there. */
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

/** A grid of points (room units, a row after a row) and their places on the cloth as a geometry, lit as one surface. */
function grid(pos: number[], uv: number[], [rows, cols]: P2): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(quads(rows, cols));
  g.computeVertexNormals();
  // (a row closed to a point whose normals cancel takes the next row's: a zero normal turns the frame black)
  return healNormals(weld(g), cols);
}

/** A point of a sheet: its place in the pattern and on the cloth (both mm). */
export interface Stitch {
  p: P3;
  uv: P2;
}

/** A sheet of cloth, draped: `at` gives the point of each row and column. It faces the way its columns cross its rows. */
export function sheet<R, C>(rows: readonly R[], cols: readonly C[], at: (row: R, col: C) => Stitch): BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [];
  for (const row of rows) {
    for (const col of cols) {
      const s = at(row, col),
        [x, y, z] = drape(s.p);
      pos.push(x * MM, y * MM, z * MM);
      uv.push(s.uv[0] / TILE, s.uv[1] / TILE);
    }
  }
  return grid(pos, uv, [rows.length, cols.length]);
}

/** Rows `r0` to `r1` of a sheet of `cols` columns as a sheet of their own, with the normals they had: two cloths sewn there shade as one surface. */
export function cutRows(g: BufferGeometry, cols: number, [r0, r1]: P2): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ] as const) {
    const part = g.getAttribute(name).array.slice(r0 * cols * size, (r1 + 1) * cols * size);
    out.setAttribute(name, new Float32BufferAttribute(part, size));
  }
  out.setIndex(quads(r1 - r0 + 1, cols));
  return out;
}

/** A point of a line on the pack and the line's frame there (room units, unit vectors): across a band on it, out of the cloth, along it. */
export interface Frame {
  p: Vector3;
  w: Vector3;
  n: Vector3;
  t: Vector3;
}

/** The frames of a line through points of the pattern, draped. `across`: the way to a band's far edge in the pattern; the line's way crossed with it is out of the cloth. */
export function rail(pts: readonly P3[], [ax, ay, az]: P3): Frame[] {
  const set = ([x, y, z]: P3) => new Vector3(...drape([x, y, z])).multiplyScalar(MM),
    line = pts.map((q) => set(q));
  return pts.map(([x, y, z], i) => {
    const p = line[i] ?? new Vector3(),
      t = (line[i + 1] ?? p)
        .clone()
        .sub(line[i - 1] ?? p)
        .normalize(),
      n = t
        .clone()
        .cross(set([x + ax, y + ay, z + az]).sub(p))
        .normalize();
    return { p, t, n, w: n.clone().cross(t) };
  });
}

/**
 * A band along a line: the section `shape` (mm across, mm out of the cloth) set on each frame. A section's face looks out where its points
 * run toward the far edge; a closed one (its first point again at its end, the far edge first) is a strap or a pipe.
 */
export function band(line: readonly Frame[], shape: readonly P2[]): BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [],
    q = new Vector3();
  for (const [a, u] of shape) {
    let run = 0,
      last = line[0]?.p;
    for (const f of line) {
      run += f.p.distanceTo(last ?? f.p) / MM;
      last = f.p;
      q.copy(f.p)
        .addScaledVector(f.w, a * MM)
        .addScaledVector(f.n, u * MM);
      pos.push(q.x, q.y, q.z);
      uv.push(a / TILE, run / TILE);
    }
  }
  return grid(pos, uv, [shape.length, line.length]);
}

/** A round section of radius `r` (mm) with `sides` sides: a piped seam's. */
export const round = (r: number, sides: number): P2[] =>
  Array.from({ length: sides + 1 }, (_, i): P2 => {
    const f = Math.PI - (i / sides) * Math.PI * 2;
    return [r * Math.cos(f), r * Math.sin(f)];
  });

/** A flat section `w` to each side (mm), from `u0` to `u1` out of the cloth, its edges eased (its face stays flat to the light): webbing, a leather tab, a slider. */
export function slab(w: number, [u0, u1]: P2): P2[] {
  const c = Math.min(w / 3, (u1 - u0) / 2),
    mid = (u0 + u1) / 2;
  return [
    [-w, mid],
    [c - w, u1],
    [2 * c - w, u1],
    [w - 2 * c, u1],
    [w - c, u1],
    [w, mid],
    [w - c, u0],
    [c - w, u0],
    [-w, mid],
  ];
}
