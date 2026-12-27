// The shapes that the client keys are cut from (`forms.ts`): plates and cushions with rounded edges, seams and holes, lofted from a drawn outline, all put
// into one mesh with each piece's colour, roughness and metalness on its vertices (`palettematerial.ts`) and its place on the keys' sheet (`sheet.ts`).
// The frame is the key's own (`dims.ts`): x along it, y across it, z up out of its label.
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { WHITE } from './cells';
import type { Cell } from './types';

/** A point of an outline and the way out of the material there. */
interface Edge {
  x: number;
  y: number;
  nx: number;
  ny: number;
}
/** A closed outline with the material on its left: counter-clockwise round a body, clockwise round a hole. */
export type Outline = readonly Edge[];
/** One step of a wall: how far in from the outline, how high. A wall goes from the bottom face up to the top one. */
type Step = readonly [inset: number, z: number];

/** What a piece is made of. `cell`: its picture on the sheet, which its colour tints (none: plain). */
export interface Look {
  c: string;
  rough: number;
  metal: number;
  cell?: Cell;
}

export interface Span {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** An arc's points from the angle `a` on through `sweep` (rad), its way out along the radius (`out` 1) or towards the middle (-1). */
function arc([x, y, r]: readonly [number, number, number], [a, sweep]: readonly [number, number], n: number): Edge[] {
  const out = Math.sign(sweep);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a + (sweep * i) / n,
      [c, s] = [Math.cos(t), Math.sin(t)];
    return { x: x + r * c, y: y + r * s, nx: out * c, ny: out * s };
  });
}

/** A rectangle with round corners: `r` at its west end and at its east end. */
export function rounded({ x0, x1, y0, y1 }: Span, [west, east]: readonly [number, number], n: number): Outline {
  const q = Math.PI / 2;
  return [
    ...arc([x1 - east, y0 + east, east], [-q, q], n),
    ...arc([x1 - east, y1 - east, east], [0, q], n),
    ...arc([x0 + west, y1 - west, west], [q, q], n),
    ...arc([x0 + west, y0 + west, west], [2 * q, q], n),
  ];
}

/** A round hole, or one stretched by `long` along the key. */
export function hole(x: number, y: number, { r, long = 0, n }: { r: number; long?: number; n: number }): Outline {
  const q = Math.PI / 2;
  return [...arc([x + long / 2, y, r], [q, -2 * q], n), ...arc([x - long / 2, y, r], [-q, -2 * q], n)];
}

/** The other side of an outline: the hole that a body leaves, the body that fills a hole. */
const inverse = (o: Outline): Outline => o.map((e) => ({ ...e, nx: -e.nx, ny: -e.ny })).toReversed();
/** A square hole; its corners are round by a hair. */
export const slot = (at: Span): Outline => inverse(rounded(at, [2, 2], 1));

/** A wall from `z0` to `z1` with its edges rounded by `r` in `n` steps; `seam`: where two shells meet, a groove runs round. */
export function wall([z0, z1]: readonly [number, number], [r, n]: readonly [number, number], seam?: number): Step[] {
  const q = Math.PI / 2,
    low = Array.from({ length: n + 1 }, (_, i): Step => {
      const t = (q * i) / n;
      return [r * (1 - Math.sin(t)), z0 + r * (1 - Math.cos(t))];
    }),
    groove: Step[] =
      seam === undefined
        ? []
        : [
            [0, seam - 5],
            [4, seam - 2],
            [4, seam + 2],
            [0, seam + 5],
          ];
  return [...low, ...groove, ...low.map(([d, z]): Step => [d, z0 + z1 - z]).toReversed()];
}

/** The way out of the material of each step of a wall, as [out, up]; the faces at its two ends come first and last. */
function slopes(steps: readonly Step[]): [number, number][] {
  const out: [number, number][] = [[0, -1]];
  for (const [i, [d, z]] of steps.slice(1).entries()) {
    const [d0, zed] = steps[i] ?? [0, 0],
      len = Math.max(1e-6, Math.hypot(d0 - d, z - zed));
    out.push([(z - zed) / len, (d - d0) / len]);
  }
  return [...out, [0, 1]];
}

type V = readonly [number, number, number];
const add = (a: V, b: V): [number, number, number] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V, k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V): [number, number, number] => scale(a, 1 / Math.max(1e-6, Math.hypot(...a)));

/** Two slopes meet round (they differ by less than about 50 degrees), or at an edge. */
const SMOOTH = 0.63;
const blend = (a: readonly [number, number], b: readonly [number, number]): [number, number] => {
  if (a[0] * b[0] + a[1] * b[1] < SMOOTH) {
    return [a[0], a[1]];
  }
  const [x, y] = [a[0] + b[0], a[1] + b[1]],
    len = Math.hypot(x, y);
  return [x / len, y / len];
};

/** A mesh in the making. */
export class Kit {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly pc: number[] = [];
  private readonly prm: number[] = [];
  private readonly index: number[] = [];
  private look: Look = { c: '#ffffff', rough: 0.6, metal: 0 };
  private rgb: readonly number[] = [1, 1, 1];
  private turned: readonly [number, number, number] = [0, 0, 0];

  /** `fine`: the model seen near; else the stand-in from afar, with the same outline and colours. */
  constructor(readonly fine: boolean) {}

  /** How many steps a curve takes, near and from afar. */
  n(near: number, far = 1): number {
    return this.fine ? near : far;
  }

  /** The next pieces are made of this. */
  of(look: Look): this {
    this.look = look;
    this.rgb = new Color(look.c).toArray();
    return this;
  }

  /** The next pieces are drawn in a frame of their own, turned by `a` (rad) at (x, y); nothing: in the key's. */
  frame(a = 0, x = 0, y = 0): this {
    this.turned = [a, x, y];
    return this;
  }

  /** The indices so far: where one part of the mesh ends and the next one starts. */
  get length(): number {
    return this.index.length;
  }

  /** A corner of the mesh: its place, its way out, and the point of the piece's picture that it shows. Its number. */
  put(
    p: readonly [number, number, number],
    n: readonly [number, number, number],
    at: readonly [number, number],
  ): number {
    const [a, x, y] = this.turned,
      [c, s] = [Math.cos(a), Math.sin(a)],
      { rough, metal, cell } = this.look;
    this.pos.push(x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, p[2]);
    this.nor.push(n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]);
    this.uv.push(...(cell ? cell(at[0], at[1]) : WHITE));
    this.pc.push(...this.rgb);
    this.prm.push(rough, metal);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  /** A body: its outline drawn up along `steps`, its two faces closed, holes through it. */
  cushion(outlines: readonly Outline[], steps: readonly Step[]): this {
    const s = slopes(steps);
    for (const o of outlines) {
      for (let k = 0; k + 1 < steps.length; k++) {
        this.band(o, [steps[k] ?? [0, 0], steps[k + 1] ?? [0, 0]], s.slice(k, k + 3));
      }
    }
    this.face(outlines, steps[0] ?? [0, 0], -1);
    this.face(outlines, steps.at(-1) ?? [0, 0], 1);
    return this;
  }

  /** One ring of a wall, from the step `a` up to `b`; `s`: the slopes before it, its own and after it. */
  private band(o: Outline, [a, b]: readonly [Step, Step], s: readonly (readonly [number, number])[]): void {
    const own = s[1] ?? [1, 0],
      rows = [
        { d: a[0], z: a[1], n: blend(own, s[0] ?? own) },
        { d: b[0], z: b[1], n: blend(own, s[2] ?? own) },
      ].map(({ d, z, n }) =>
        o.map((e) => {
          const [x, y] = [e.x - e.nx * d, e.y - e.ny * d];
          // (the picture runs down over the edge)
          return this.put([x, y, z], [e.nx * n[0], e.ny * n[0], n[1]], [x, y - e.ny * z]);
        }),
      ),
      [low = [], up = []] = rows;
    for (const [i, p] of low.entries()) {
      const j = (i + 1) % low.length,
        [q = 0, r = 0, t = 0] = [low[j], up[j], up[i]];
      this.tri(p, q, r);
      this.tri(p, r, t);
    }
  }

  /** A flat face over the outlines, `d` in from them, at `z`, seen from above (`way` 1) or below (-1). */
  face(outlines: readonly Outline[], [d, z]: Step, way: 1 | -1): this {
    const rings = outlines.map((o) => o.map((e) => new Vector2(e.x - e.nx * d, e.y - e.ny * d))),
      [outer = [], ...holes] = rings,
      ids = rings.flat().map((p) => this.put([p.x, p.y, z], [0, 0, way], [p.x, p.y]));
    for (const t of ShapeUtils.triangulateShape(outer, holes)) {
      const [a = 0, b = 0, c = 0] = t.map((i) => ids[i] ?? 0);
      if (way > 0) {
        this.tri(a, b, c);
      } else {
        this.tri(a, c, b);
      }
    }
    return this;
  }

  /** A plain box. */
  box(at: Span, [z0, z1]: readonly [number, number]): this {
    return this.cushion(
      [rounded(at, [1, 1], 1)],
      [
        [0, z0],
        [0, z1],
      ],
    );
  }

  /** A round bar bent along `line` (closed), `r` thick: a cord, a ring. */
  loop(line: readonly (readonly [number, number, number])[], r: number, sides: number): this {
    const at = (i: number): readonly [number, number, number] => line[(i + line.length) % line.length] ?? [0, 0, 0],
      rings = line.map((p, i) => {
        const [a, b] = [at(i - 1), at(i + 1)],
          t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
          side = unit(Math.abs(t[2]) > 0.9 ? cross(t, [0, 1, 0]) : cross(t, [0, 0, 1])),
          up = cross(side, t);
        return Array.from({ length: sides }, (_, k) => {
          const g = (2 * Math.PI * k) / sides,
            n = add(scale(side, Math.cos(g)), scale(up, Math.sin(g)));
          return this.put(add(p, scale(n, r)), n, [p[0], p[1]]);
        });
      });
    for (const [i, ring] of rings.entries()) {
      const next = rings[(i + 1) % rings.length] ?? ring;
      for (const [k, p] of ring.entries()) {
        const j = (k + 1) % sides,
          [q = 0, s = 0, u = 0] = [ring[j], next[j], next[k]];
        this.tri(p, u, s);
        this.tri(p, s, q);
      }
    }
    return this;
  }

  /** The mesh, turned so that the label looks up (3D: y up, the key's north away from the viewer). */
  bake(): BufferGeometry {
    const g = new BufferGeometry(),
      set = (name: string, v: number[], n: number): void => {
        g.setAttribute(name, new BufferAttribute(new Float32Array(v), n));
      };
    set('position', this.pos, 3);
    set('normal', this.nor, 3);
    set('uv', this.uv, 2);
    set('_pc', this.pc, 3);
    set('_prm', this.prm, 2);
    g.setIndex(this.index);
    g.rotateX(-Math.PI / 2);
    return g;
  }
}
