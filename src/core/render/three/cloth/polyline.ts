// Flat points and the lines through them: a cloth pattern's edges (pattern.ts), their lengths and even steps. Pure maths.

export type P2 = readonly [number, number];

const ORIGIN: P2 = [0, 0];

/** The point at `i`; the origin outside the list (the meshing's indices stay inside). */
export const pointOf = (pts: readonly P2[], i: number): P2 => pts[i] ?? ORIGIN;

export const dist = (a: P2, b: P2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function polyLength(pts: readonly P2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    s += dist(pointOf(pts, i - 1), pointOf(pts, i));
  }
  return s;
}

/** `n` equal steps along a polyline: n + 1 points, its ends kept. */
export function resample(pts: readonly P2[], n: number): P2[] {
  const total = polyLength(pts),
    out: P2[] = [pointOf(pts, 0)];
  let seg = 1,
    at = 0;
  for (let k = 1; k < n; k++) {
    const want = (total * k) / n;
    while (seg < pts.length - 1 && at + dist(pointOf(pts, seg - 1), pointOf(pts, seg)) < want) {
      at += dist(pointOf(pts, seg - 1), pointOf(pts, seg));
      seg++;
    }
    const a = pointOf(pts, seg - 1),
      b = pointOf(pts, seg),
      l = dist(a, b) || 1,
      t = (want - at) / l;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  out.push(pointOf(pts, pts.length - 1));
  return out;
}

/** The point `s` of the way along a polyline (0 its start, 1 its end). */
export function pointAt(pts: readonly P2[], s: number): P2 {
  let want = polyLength(pts) * Math.min(1, Math.max(0, s));
  for (let i = 1; i < pts.length; i++) {
    const a = pointOf(pts, i - 1),
      b = pointOf(pts, i),
      l = dist(a, b);
    if (want <= l || i === pts.length - 1) {
      const t = l > 0 ? Math.min(1, want / l) : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    want -= l;
  }
  return pointOf(pts, 0);
}
