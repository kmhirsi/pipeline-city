// The air of the room round the air conditioner, as the overlay shows it. The ways are known (`roomways.ts`), so nothing is solved: parcels run along lanes (as
// `rack/airlanes.ts` has it in a server), and the ribbons of the PC's air draw them. Pure: no Three.
import { must } from '@/core/render/must';
import { TRAIL } from '@/features/board/render/three/air/partConst';
import type { Kind, P3 } from './roomways';

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** A number in [0, 1) that looks like chance, always the same for `i`. */
const chance = (i: number): number => {
  const v = Math.sin(i * 127.1 + 3.7) * 43_758.5453;
  return v - Math.floor(v);
};

/** The steps of a lane's table, the parcels on each lane, the lanes side by side and over each other, the points of a trail apart (s). */
const POINTS = 56,
  PARCELS = { cold: 8, warm: 7 } as const,
  GRID = { cold: [9, 4], warm: [8, 3] } as const,
  STEP = 0.075;
/** How fast it is shown at the full load (units a second), and over how much of its way it comes and goes at the ends (units). */
const SPEED = { cold: 9500, warm: 5200 } as const,
  FADE = { first: 1100, last: 2600 } as const;

/** A point `u` (0 to 1) of a smooth line through these (Catmull-Rom). */
function onLine(pts: readonly P3[], u: number): P3 {
  const f = u * (pts.length - 1),
    k = Math.min(pts.length - 2, Math.floor(f)),
    t = f - k,
    at = (i: number): P3 => must(pts[Math.min(pts.length - 1, Math.max(0, i))], 'lane point'),
    [p, q, r, s] = [at(k - 1), at(k), at(k + 1), at(k + 2)],
    one = (i: 0 | 1 | 2): number => {
      const [a, b, c, d] = [p[i], q[i], r[i], s[i]];
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    };
  return [one(0), one(1), one(2)];
}

/** How the air goes now: how hard the unit blows (0 to 1), and its temperature where it starts and where it ends its way. */
interface Blow {
  level: number;
  from: number;
  to: number;
}

export class RoomAir {
  readonly cap: number;
  readonly count: number;
  readonly P: Float32Array;
  readonly T: Float32Array;
  readonly A: Float32Array;
  readonly K: Uint8Array;
  /** Each lane as `POINTS` equal steps, and its length. */
  private readonly table: Float32Array;
  private readonly long: number[] = [];
  /** Where each parcel is on its lane (0 to 1). */
  private readonly way: Float32Array;
  private readonly each: number;

  constructor(
    private readonly kind: Kind,
    wayAt: (lane: readonly [number, number]) => P3[],
  ) {
    const [nu, nv] = GRID[kind],
      lanes = nu * nv;
    this.each = PARCELS[kind];
    this.table = new Float32Array(lanes * (POINTS + 1) * 3);
    for (let i = 0; i < lanes; i++) {
      const u = ((i % nu) + 0.2 + 0.6 * chance(i)) / nu,
        v = (Math.floor(i / nu) + 0.2 + 0.6 * chance(i + 0.4)) / nv;
      this.lay(i, wayAt([u, v]));
    }
    this.cap = lanes * this.each;
    this.count = this.cap;
    this.P = new Float32Array(this.cap * TRAIL * 3);
    this.T = new Float32Array(this.cap);
    this.A = new Float32Array(this.cap);
    this.K = new Uint8Array(this.cap);
    this.way = Float32Array.from({ length: this.cap }, (_, i) => ((i % this.each) + chance(i + 0.7)) / this.each);
  }

  /** The lane `i` through these points, in steps of one length. */
  private lay(i: number, pts: readonly P3[]): void {
    const fine = POINTS * 6,
      line = Array.from({ length: fine + 1 }, (_, k) => onLine(pts, k / fine)),
      far = [0];
    let long = 0;
    for (const [k, p] of line.entries()) {
      const b = line[k - 1];
      if (b) {
        long += Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]);
        far.push(long);
      }
    }
    this.long[i] = long;
    let k = 0;
    for (let s = 0; s <= POINTS; s++) {
      while (k < fine && (far[k] ?? 0) < (s / POINTS) * long) {
        k++;
      }
      this.table.set(must(line[k], 'lane point'), (i * (POINTS + 1) + s) * 3);
    }
  }

  /** `dt` seconds go by. */
  step(dt: number, { level, from, to }: Blow): void {
    for (let i = 0; i < this.cap; i++) {
      const long = this.long[Math.floor(i / this.each)] ?? 1,
        speed = SPEED[this.kind] * (0.3 + 0.7 * level) * (0.85 + 0.3 * chance(i + 0.5)),
        u = ((this.way[i] ?? 0) + (level > 0 ? (speed * dt) / long : 0)) % 1,
        ends = Math.min((u * long) / FADE.first, ((1 - u) * long) / FADE.last, 1);
      this.way[i] = u;
      this.A[i] = level > 0 ? Math.max(0, ends) * (0.5 + 0.5 * level) : 0;
      this.T[i] = mix(from, to, u);
      for (let k = 0; k < TRAIL; k++) {
        this.put(i, k, Math.max(0, u - (k * speed * STEP) / long));
      }
    }
  }

  /** The point `k` of the trail of the parcel `i`, at `u` of its lane, a little off it in a slow wave. */
  private put(i: number, k: number, u: number): void {
    const f = u * POINTS,
      s = Math.min(POINTS - 1, Math.floor(f)),
      o = (Math.floor(i / this.each) * (POINTS + 1) + s) * 3,
      wide = Math.min(1, u * 8) * 260;
    for (const axis of [0, 1, 2]) {
      const off = (chance(i + axis * 0.31) - 0.5) * 1.6 + 0.35 * Math.sin((u * 14 + i) * (1 + axis * 0.4));
      this.P[(i * TRAIL + k) * 3 + axis] =
        mix(this.table[o + axis] ?? 0, this.table[o + 3 + axis] ?? 0, f - s) + wide * off;
    }
  }
}
