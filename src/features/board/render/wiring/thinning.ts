// How a bundle of lit lanes thins out with distance: lanes closer than a few pixels merge into one stroke, so from far every second lane keeps its
// light, from farther every fourth. The eye then still sees separate lines. Pure geometry.
import { must } from '@/core/render/must';
import { slice } from './arc';
import type { Lane, Pt } from './types';

/** Lanes farther apart than this (units) are not one bundle. */
const APART = 110;
/** The gap of a lane that never goes out. */
export const ALWAYS = 9999;

function toSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy || 1,
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** How far the middle of `lane` runs from `other`. */
function pitchTo(lane: Lane, other: Lane): number {
  const p = slice(lane, lane.len / 2, lane.len).at(0) ?? must(lane.pts[0], 'lane point');
  return Math.min(...other.pts.slice(1).map((q, i) => toSegment(p, must(other.pts[i], 'lane point'), q)));
}

/**
 * For each of a bus's lanes in their order: the spacing (units) of the lanes that are lit whenever this one is. The first lane of a bundle is
 * always lit, the odd ones only while the pitch itself can be seen, the ones between at twice the pitch, four times, and so on.
 */
export function bundleGaps(lanes: readonly Lane[]): number[] {
  let k = 0;
  return lanes.map((lane, i) => {
    const before = lanes[i - 1],
      pitch = before ? pitchTo(lane, before) : Infinity;
    k = pitch < APART ? k + 1 : 0;
    // (k & -k: the largest power of two that divides the lane's place)
    return k === 0 ? ALWAYS : Math.min(ALWAYS, Math.round(pitch * (k & -k)));
  });
}
