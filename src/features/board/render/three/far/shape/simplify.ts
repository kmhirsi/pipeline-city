// Fewer triangles for a body with the same outline: the edge whose loss moves the surface least goes first (the quadric error of Garland and Heckbert).
import { Heap } from './heap';
import { at } from './types';

/** A mesh of welded corners: places (three numbers a corner) and triangles. */
export interface Mesh {
  xyz: Float64Array;
  tri: Int32Array;
}

/** How much an open edge holds its place against the faces' own. */
const RIM = 4;
/** A triangle may turn no farther than this (the cosine) as an edge goes. */
const TURN = 0.2;

/** The simplifier's state: ten numbers of quadric a corner, the triangles round each corner, and how often a corner changed. */
class Simplifier {
  private readonly q: Float64Array;
  private readonly round: number[][];
  private readonly rev: Int32Array;
  private readonly gone: Uint8Array;
  private readonly heap = new Heap();
  private readonly ends: number[] = [];
  private readonly revs: number[] = [];
  private readonly spot = [0, 0, 0];
  private left: number;

  constructor(private readonly m: Mesh) {
    const n = m.xyz.length / 3;
    this.q = new Float64Array(10 * n);
    this.round = Array.from({ length: n }, () => []);
    this.rev = new Int32Array(n);
    this.gone = new Uint8Array(m.tri.length / 3);
    this.left = m.tri.length / 3;
    for (let t = 0; t < this.left; t++) {
      for (let c = 0; c < 3; c++) {
        this.round[at(m.tri, 3 * t + c)]?.push(t);
      }
      const [x, y, z, len] = this.normal(t);
      if (len > 0) {
        this.plane(t, [x, y, z], len);
      }
    }
    this.edges();
  }

  /** The unit normal of a triangle and twice its area. */
  private normal(t: number, moved = -1, other = -1): [number, number, number, number] {
    const { xyz, tri } = this.m,
      p = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const v = at(tri, 3 * t + c),
        here = v === moved || v === other;
      for (let a = 0; a < 3; a++) {
        p[3 * c + a] = here ? at(this.spot, a) : at(xyz, 3 * v + a);
      }
    }
    const ux = at(p, 3) - at(p, 0),
      uy = at(p, 4) - at(p, 1),
      uz = at(p, 5) - at(p, 2),
      vx = at(p, 6) - at(p, 0),
      vy = at(p, 7) - at(p, 1),
      vz = at(p, 8) - at(p, 2);
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx,
      len = Math.hypot(x, y, z);
    return len > 0 ? [x / len, y / len, z / len, len] : [0, 0, 0, 0];
  }

  /** Adds the plane through triangle `t`'s first corner with the normal `n` to its three corners. */
  private plane(t: number, n: readonly [number, number, number], weight: number): void {
    const { xyz, tri } = this.m,
      v = 3 * at(tri, 3 * t),
      d = -(n[0] * at(xyz, v) + n[1] * at(xyz, v + 1) + n[2] * at(xyz, v + 2));
    for (let c = 0; c < 3; c++) {
      this.add(at(tri, 3 * t + c), [...n, d], weight);
    }
  }

  private add(v: number, p: readonly [number, number, number, number], w: number): void {
    const { q } = this;
    let k = 10 * v;
    for (let i = 0; i < 4; i++) {
      for (let j = i; j < 4; j++) {
        q[k] = at(q, k) + w * at(p, i) * at(p, j);
        k++;
      }
    }
  }

  /** Each edge once in the heap; an open one holds its place with a plane square to its triangle. */
  private edges(): void {
    const { tri, xyz } = this.m,
      uses = new Map<number, number>(),
      n = xyz.length / 3;
    const key = (a: number, b: number): number => Math.min(a, b) * n + Math.max(a, b);
    for (let i = 0; i < tri.length; i++) {
      const next = i % 3 === 2 ? i - 2 : i + 1,
        k = key(at(tri, i), at(tri, next));
      uses.set(k, (uses.get(k) ?? 0) + 1);
    }
    for (let i = 0; i < tri.length; i++) {
      const next = i % 3 === 2 ? i - 2 : i + 1,
        a = at(tri, i),
        b = at(tri, next);
      if (uses.get(key(a, b)) === 1) {
        this.rim(Math.floor(i / 3), a, b);
      }
    }
    for (const k of uses.keys()) {
      this.offer(Math.floor(k / n), k % n);
    }
  }

  private rim(t: number, a: number, b: number): void {
    const { xyz } = this.m,
      [nx, ny, nz] = this.normal(t),
      ex = at(xyz, 3 * b) - at(xyz, 3 * a),
      ey = at(xyz, 3 * b + 1) - at(xyz, 3 * a + 1),
      ez = at(xyz, 3 * b + 2) - at(xyz, 3 * a + 2),
      x = ey * nz - ez * ny,
      y = ez * nx - ex * nz,
      z = ex * ny - ey * nx,
      len = Math.hypot(x, y, z);
    if (len > 0) {
      const p = [x / len, y / len, z / len] as const,
        d = -(p[0] * at(xyz, 3 * a) + p[1] * at(xyz, 3 * a + 1) + p[2] * at(xyz, 3 * a + 2));
      for (const v of [a, b]) {
        this.add(v, [...p, d], RIM * len * len);
      }
    }
  }

  /** The error of the corners `a` and `b` as one at `this.spot`. */
  private error(a: number, b: number): number {
    const { q, spot } = this,
      [x = 0, y = 0, z = 0] = spot,
      g = (i: number): number => at(q, 10 * a + i) + at(q, 10 * b + i);
    return (
      x * x * g(0) +
      2 * x * y * g(1) +
      2 * x * z * g(2) +
      2 * x * g(3) +
      y * y * g(4) +
      2 * y * z * g(5) +
      2 * y * g(6) +
      z * z * g(7) +
      2 * z * g(8) +
      g(9)
    );
  }

  /** Puts the best place for the two corners as one in `spot`: one of them, or their middle. Its error. */
  private best(a: number, b: number): number {
    const { xyz } = this.m,
      { spot } = this;
    let least = Infinity;
    for (const w of [0, 1, 0.5]) {
      for (let k = 0; k < 3; k++) {
        spot[k] = at(xyz, 3 * a + k) * (1 - w) + at(xyz, 3 * b + k) * w;
      }
      const e = this.error(a, b);
      if (e < least) {
        least = e;
        this.keep = w;
      }
    }
    for (let k = 0; k < 3; k++) {
      spot[k] = at(xyz, 3 * a + k) * (1 - this.keep) + at(xyz, 3 * b + k) * this.keep;
    }
    return Math.max(0, least);
  }
  private keep = 0;

  private offer(a: number, b: number): void {
    const cost = this.best(a, b),
      e = this.ends.length / 2,
      { xyz } = this.m,
      far = Math.hypot(
        at(xyz, 3 * a) - at(xyz, 3 * b),
        at(xyz, 3 * a + 1) - at(xyz, 3 * b + 1),
        at(xyz, 3 * a + 2) - at(xyz, 3 * b + 2),
      );
    this.ends.push(a, b);
    this.revs.push(at(this.rev, a) + at(this.rev, b));
    // (of two that cost the same the short one goes first)
    this.heap.push(e, cost + 1e-3 * far * far);
  }

  /** Does a triangle round `a` (not one of `b`) turn over as `a` goes to the spot? */
  private flips(a: number, b: number): boolean {
    const { tri } = this.m;
    for (const t of this.round[a] ?? []) {
      if (at(this.gone, t) > 0 || [0, 1, 2].some((c) => at(tri, 3 * t + c) === b)) {
        continue;
      }
      const was = this.normal(t),
        now = this.normal(t, a, b);
      if (was[3] > 0 && was[0] * now[0] + was[1] * now[1] + was[2] * now[2] < TURN) {
        return true;
      }
    }
    return false;
  }

  /** `b` becomes `a`, at the spot. */
  private join(a: number, b: number): void {
    const { tri, xyz } = this.m,
      ra = this.round[a] ?? [];
    for (let k = 0; k < 3; k++) {
      xyz[3 * a + k] = at(this.spot, k);
    }
    for (let k = 0; k < 10; k++) {
      this.q[10 * a + k] = at(this.q, 10 * a + k) + at(this.q, 10 * b + k);
    }
    for (const t of this.round[b] ?? []) {
      if (at(this.gone, t) > 0) {
        continue;
      }
      const has = [0, 1, 2].some((c) => at(tri, 3 * t + c) === a);
      if (has) {
        this.gone[t] = 1;
        this.left--;
      } else {
        for (let c = 0; c < 3; c++) {
          if (at(tri, 3 * t + c) === b) {
            tri[3 * t + c] = a;
          }
        }
        ra.push(t);
      }
    }
    this.round[b] = [];
    this.round[a] = ra.filter((t) => at(this.gone, t) === 0);
    this.rev[b] = -1e9;
    this.rev[a] = at(this.rev, a) + 1;
  }

  /** Edges go until `most` triangles are left, or the next costs over `enough` (a distance in units, weighed by its area). */
  run(most: number, enough: number): Mesh {
    const { tri } = this.m;
    while (this.heap.size > 0) {
      const { item, key } = this.heap.pop(),
        a = at(this.ends, 2 * item),
        b = at(this.ends, 2 * item + 1);
      if (this.left <= most && key > enough) {
        break;
      }
      if (at(this.rev, a) < 0 || at(this.rev, b) < 0 || at(this.revs, item) !== at(this.rev, a) + at(this.rev, b)) {
        continue;
      }
      this.best(a, b);
      if (this.flips(a, b) || this.flips(b, a)) {
        continue;
      }
      this.join(a, b);
      const near = new Set<number>();
      for (const t of this.round[a] ?? []) {
        for (let c = 0; c < 3; c++) {
          near.add(at(tri, 3 * t + c));
        }
      }
      near.delete(a);
      for (const v of near) {
        this.offer(a, v);
      }
    }
    const out: number[] = [];
    for (let t = 0; t < this.gone.length; t++) {
      if (at(this.gone, t) === 0) {
        out.push(at(tri, 3 * t), at(tri, 3 * t + 1), at(tri, 3 * t + 2));
      }
    }
    return { xyz: this.m.xyz, tri: Int32Array.from(out) };
  }
}

/** `m` with at most `most` triangles, and with no edge whose loss costs under `enough`. It changes `m`. */
export const simplify = (m: Mesh, most: number, enough: number): Mesh => new Simplifier(m).run(most, enough);
