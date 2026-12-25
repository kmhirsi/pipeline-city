// Arc lengths along a lane: the piece of it between two of them, and the pieces that run on the surface. Pure geometry.
import { must } from '@/core/render/must';
import type { Lane, Pt } from './types';

/** The part of a lane between arc lengths `a` and `b` (clamped to the lane). */
export function slice(lane: Lane, a: number, b: number): Pt[] {
  const from = Math.max(0, a),
    to = Math.min(lane.len, b);
  if (to - from < 0.5) {
    return [];
  }
  const out: Pt[] = [];
  let s = 0;
  for (const [i, d] of lane.seg.entries()) {
    const s0 = s;
    s += d;
    if (s <= from || s0 >= to) {
      continue;
    }
    const p = must(lane.pts[i], 'lane point'),
      q = must(lane.pts[i + 1], 'lane point');
    const at = (x: number): Pt => {
      const f = d ? (x - s0) / d : 0;
      return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    };
    if (out.length === 0) {
      out.push(at(Math.max(from, s0)));
    }
    out.push(at(Math.min(to, s))); // (the end of this stretch is the start of the next)
  }
  return out;
}

/** The parts of arc lengths `a..b` on the surface: where a lane dives (`Lane.hops`) nothing shows. */
export function surfaced(lane: Lane, a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  let at = a;
  for (const [h0, h1] of lane.hops ?? []) {
    if (h1 <= at) {
      continue;
    }
    if (h0 >= b) {
      break;
    }
    if (h0 > at) {
      out.push([at, h0]);
    }
    at = h1;
  }
  if (at < b) {
    out.push([at, b]);
  }
  return out;
}
