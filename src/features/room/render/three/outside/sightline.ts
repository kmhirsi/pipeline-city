// What of the city the window can never show (`seen.ts` holds the answer, `seen.test.ts` makes it): a building behind others, or the low part
// of one. Every line of sight out of the room goes through the window, and nothing stands between the room's eye and the glass that matters
// here: what no point of the glass sees, no eye in the room sees. So the maths looks out from many points of the glass. For each of them it goes
// through the city from near to far, and keeps for each bearing how high the roofs passed so far reach: all under that line is hidden. Pure.
import type * as gridTypes from './plangrid';
import { aheadOf } from './planview';

/** The bearings all round a point. */
const BINS = 8192,
  TAU = 2 * Math.PI;
/** Each bearing's direction (x, z), and whether it leads out in front of our facade. */
const DIR = Array.from({ length: BINS + 1 }, (_, k): readonly [number, number] => [
  Math.cos((k / BINS) * TAU),
  Math.sin((k / BINS) * TAU),
]);
const OUT = Uint8Array.from(DIR, ([x, z]) => (aheadOf(x, z) > 0 ? 1 : 0));

/** A point the city is seen from (m). */
export type Eye = readonly [x: number, y: number, z: number];
/** A solid block from the ground up to `top` (m). */
export interface Solid extends gridTypes.Rect {
  top: number;
}

const wrap = (k: number): number => ((k % BINS) + BINS) % BINS;
const nearest = (r: gridTypes.Rect, [x, , z]: Eye): number =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
const farthest = (r: gridTypes.Rect, [x, , z]: Eye): number =>
  Math.hypot(Math.max(x - r.x0, r.x1 - x), Math.max(z - r.z0, r.z1 - z));

/** The bearings (in bins, not wrapped) a rect spans, seen from outside it. */
function span(r: gridTypes.Rect, [x, , z]: Eye): [number, number] {
  const mid = Math.atan2((r.z0 + r.z1) / 2 - z, (r.x0 + r.x1) / 2 - x);
  let lo = 0,
    hi = 0;
  for (const cx of [r.x0, r.x1]) {
    for (const cz of [r.z0, r.z1]) {
      let d = Math.atan2(cz - z, cx - x) - mid;
      d -= TAU * Math.round(d / TAU);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  }
  return [((mid + lo) / TAU) * BINS, ((mid + hi) / TAU) * BINS];
}

/** The slope under which a solid stops every line of sight at bin edge `k`: over its near side looking up, over its far side looking down. */
function slopeAt(s: Solid, [x, y, z]: Eye, k: number): number {
  const [dx, dz] = DIR[k] ?? [1, 0],
    ax = (s.x0 - x) / dx,
    bx = (s.x1 - x) / dx,
    az = (s.z0 - z) / dz,
    bz = (s.z1 - z) / dz,
    into = Math.max(Math.min(ax, bx), Math.min(az, bz)),
    out = Math.min(Math.max(ax, bx), Math.max(az, bz)),
    rise = s.top - y;
  if (out <= into || into <= 0) {
    return -Infinity;
  }
  return rise < 0 ? rise / out : rise / into;
}

/** `list`'s places, by their distance `far`, the nearest first. */
function byDistance<T>(list: readonly T[], far: (t: T) => number): { i: number; d: number }[] {
  return list.map((t, i) => ({ i, d: far(t) })).toSorted((a, b) => a.d - b.d);
}

/** Lifts the line of what is hidden by one solid: only at the bearings it fills from edge to edge. */
function lift(line: Float64Array, s: Solid, eye: Eye): void {
  const [a, b] = span(s, eye);
  let last = -Infinity;
  for (let k = Math.ceil(a); k <= b; k++) {
    const slope = slopeAt(s, eye, wrap(k)),
      q = wrap(k - 1),
      both = Math.min(last, slope);
    if (both > (line[q] ?? Infinity)) {
      line[q] = both;
    }
    last = slope;
  }
}

/** The height (m) under which no line of sight from `eye` reaches the rect, at the line as it stands. */
function under(line: Float64Array, r: gridTypes.Rect, { eye, near }: { eye: Eye; near: number }): number {
  const [a, b] = span(r, eye);
  let low = Infinity;
  for (let k = Math.floor(a); k < b; k++) {
    const q = wrap(k);
    // (a bearing that leads back into our own building: no line of sight goes there)
    if (OUT[q] === 1 || OUT[q + 1] === 1) {
      low = Math.min(low, line[q] ?? -Infinity);
    }
  }
  return eye[1] + low * (low < 0 ? farthest(r, eye) : near);
}

/**
 * For each of `rects`, the height (m) under which nothing on it is ever seen from any of `eyes`: past `solids`, each of which hides what stands
 * wholly behind it. `Infinity`: it stands behind our own facade.
 */
export function hiddenUnder(
  rects: readonly gridTypes.Rect[],
  solids: readonly Solid[],
  eyes: readonly Eye[],
): Float64Array {
  const out = new Float64Array(rects.length).fill(Infinity),
    line = new Float64Array(BINS);
  for (const eye of eyes) {
    line.fill(-Infinity);
    const walls = byDistance(solids, (s) => farthest(s, eye));
    let next = 0;
    for (const { i, d: near } of byDistance(rects, (r) => nearest(r, eye))) {
      for (let w = walls[next]; w !== undefined && w.d <= near; w = walls[++next]) {
        const s = solids[w.i];
        if (s) {
          lift(line, s, eye);
        }
      }
      const r = rects[i];
      if (r) {
        out[i] = Math.min(out[i] ?? Infinity, under(line, r, { eye, near }));
      }
    }
  }
  return out;
}
