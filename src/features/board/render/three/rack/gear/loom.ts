// The skin of all the leads of a rack in one mesh (docs/render/rack.md "The gear"). The PC's `Sleeve` samples a strand evenly, so a lead of 3 m with bends of 10 mm
// would need hundreds of rings; here the rings stand where the way bends (`bent`). Its frame along the lead is the sleeve's own (`sleeveframe.ts`). Each strand has
// its radius and its colour, so power leads, patch leads and a fibre are one draw.
import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import type * as threeTypes from 'three';
import { num } from '@/core/render/three/cloth/num';
import { cross, leastAxis, square, tangent } from '@/core/render/three/sleeveframe';
import type * as frameTypes from '@/core/render/three/sleeveframe';
import { bent } from './bends';
import type * as bendsTypes from './bends';
import { mm, pvcMat } from './parts';

export interface StrandLook {
  r: number;
  tone: number;
  bend: number;
  /** Its rings, when they are not the loom's. */
  rings?: number;
}
/** How fine: the rings of a strand, the sides round it, the most that a piece of a bend turns (rad). */
export interface LoomMesh {
  rings: number;
  sides: number;
  step: number;
}

type Point = readonly [x: number, y: number, z: number];

/** How much a way loses without its corner `b` (the triangle's area, doubled). */
function weight(a: Point, b: Point, c: Point): number {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}
/** The way with only its `n` corners that count the most; its ends stay. */
function fewer(p: readonly Point[], n: number): [number, number, number][] {
  const left = p.map(([x, y, z]): [number, number, number] => [x, y, z]);
  while (left.length > Math.max(2, n)) {
    const lost = left.map((b, i) => weight(left[i - 1] ?? b, b, left[i + 1] ?? b)).slice(1, -1);
    left.splice(lost.indexOf(Math.min(...lost)) + 1, 1);
  }
  return left;
}

/** The ways' points brought to `n`: the longest pieces are split; too many, and the corners that count the least are left out. */
export function toCount(p: readonly Point[], n: number): [number, number, number][] {
  if (p.length > n) {
    return fewer(p, n);
  }
  const len = p.slice(1).map((q, i) => {
      const o = p[i] ?? q;
      return Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
    }),
    cuts = len.map(() => 1);
  for (let left = n - p.length; left > 0; left--) {
    let best = 0;
    for (const [i, l] of len.entries()) {
      best = l / (cuts[i] ?? 1) > (len[best] ?? 0) / (cuts[best] ?? 1) ? i : best;
    }
    cuts[best] = (cuts[best] ?? 1) + 1;
  }
  const out: [number, number, number][] = [];
  for (const [i, c] of cuts.entries()) {
    const a = p[i] ?? [0, 0, 0],
      b = p[i + 1] ?? a;
    for (let k = 0; k < c; k++) {
      out.push([a[0] + ((b[0] - a[0]) * k) / c, a[1] + ((b[1] - a[1]) * k) / c, a[2] + ((b[2] - a[2]) * k) / c]);
    }
  }
  const [x, y, z] = p.at(-1) ?? [0, 0, 0];
  out.push([x, y, z]);
  return out;
}

export class Loom {
  readonly mesh: Mesh<BufferGeometry, threeTypes.MeshStandardMaterial>;
  private readonly pos: BufferAttribute;
  private readonly nrm: BufferAttribute;
  /** The rings of each strand, the first of them, and the points of its way. */
  private readonly spans: readonly { rings: number; first: number; even: Float64Array }[];

  constructor(
    private readonly looks: readonly StrandLook[],
    private readonly size: LoomMesh,
  ) {
    const { sides } = size,
      counts = looks.map((l) => l.rings ?? size.rings),
      n = counts.reduce((a, b) => a + b, 0) * sides,
      g = new BufferGeometry(),
      rgb = new Float32Array(n * 3),
      idx: number[] = [],
      c = new Color();
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3);
    this.nrm = new BufferAttribute(new Float32Array(n * 3), 3);
    this.spans = counts.map((rings, i) => ({
      rings,
      first: counts.slice(0, i).reduce((a, b) => a + b, 0),
      even: new Float64Array(rings * 3),
    }));
    for (const [s, { rings, first }] of this.spans.entries()) {
      const base = first * sides;
      c.set(looks[s]?.tone ?? 0);
      for (let v = 0; v < rings * sides; v++) {
        rgb.set([c.r, c.g, c.b], (base + v) * 3);
      }
      for (let i = 0; i + 1 < rings; i++) {
        for (let j = 0; j < sides; j++) {
          const a = base + i * sides + j,
            b = base + i * sides + ((j + 1) % sides);
          idx.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
    g.setIndex(idx);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nrm);
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    const m = pvcMat(0xff_ff_ff).clone();
    m.vertexColors = true;
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'rack leads';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /** Skins the strand `s` along its way (its corners, mm). */
  lay(s: number, way: readonly bendsTypes.Corner[]): void {
    const look = this.looks[s],
      span = this.spans[s];
    if (!look || !span) {
      return;
    }
    const { sides, step } = this.size,
      { rings, first, even } = span,
      points = toCount(
        bent(way, look.bend, step).map(([x, y, z]) => [mm(x), mm(y), mm(z)]),
        rings,
      ),
      t: frameTypes.Vec = [0, 0, 0],
      r = mm(look.r);
    for (const [i, p] of points.entries()) {
      even.set(p, i * 3);
    }
    tangent(even, 0, t);
    const n = leastAxis(t);
    for (let i = 0; i < rings; i++) {
      tangent(even, i, t);
      square(n, t);
      const b = cross(t, n);
      for (let j = 0; j < sides; j++) {
        const th = (j / sides) * Math.PI * 2,
          [c, d] = [Math.cos(th), Math.sin(th)],
          v = (first + i) * sides + j,
          [x, y, z] = [c * n[0] + d * b[0], c * n[1] + d * b[1], c * n[2] + d * b[2]];
        this.nrm.setXYZ(v, x, y, z);
        this.pos.setXYZ(v, num(even, i * 3) + x * r, num(even, i * 3 + 1) + y * r, num(even, i * 3 + 2) + z * r);
      }
    }
  }

  /** After the strands are laid: the new corners go to the card. */
  done(): void {
    this.pos.needsUpdate = true;
    this.nrm.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
