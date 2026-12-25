// The runs on the processor package's substrate (`cpuArt`, devices.ts): from the inner row of pads, two between each two capacitors of the ring, in under the lid to the die. Pure geometry from
// the capacitors' own places, so a run always passes between them.
import type { Rect } from './layout/layout';

type Pt = readonly [number, number];

/** A pad's pitch, the first pad's place along a side, and how far in from the edge the inner row ends (`cpuArt` draws them). */
const PAD_PITCH = 20,
  PAD_FIRST = 70,
  ROW_IN = 68;
/** Half the way between the two runs of a gap. */
const HALF_PAIR = 4.4;

/** The runs of one side in its own frame: `t` along the side, `o` in from the edge. */
function sideRuns(caps: readonly { t0: number; t1: number }[], to: number): Pt[][] {
  const inOrder = caps.toSorted((p, q) => p.t0 - q.t0);
  return inOrder.slice(1).flatMap((c, i) => {
    const mid = ((inOrder[i]?.t1 ?? c.t0) + c.t0) / 2,
      left = PAD_FIRST + Math.floor((mid - PAD_FIRST) / PAD_PITCH) * PAD_PITCH;
    return [-1, 1].map((s): Pt[] => {
      const pad = s < 0 ? left : left + PAD_PITCH,
        // (on the pad's own edge when the gap is not over it: the run leaves the pad a little to the side)
        from = pad + Math.max(-4, Math.min(4, mid + s * HALF_PAIR - pad)),
        at = mid + s * HALF_PAIR,
        jog = Math.abs(at - from);
      return [
        [from, ROW_IN],
        [from, ROW_IN + 1],
        [at, ROW_IN + 1 + jog],
        [at, to],
      ] satisfies Pt[];
    });
  });
}

/** Every run on the package `k` from its pads to its die `d`, between the capacitors `caps` (board space). */
export function cpuFan(k: Rect, d: Rect, caps: readonly Rect[]): Pt[][] {
  const right = k.x + k.w,
    low = k.y + k.h,
    flat = caps.filter((c) => c.w > c.h),
    tall = caps.filter((c) => c.w < c.h);
  const north = sideRuns(
      flat.filter((c) => c.y < d.y).map((c) => ({ t0: c.x - k.x, t1: c.x + c.w - k.x })),
      d.y - k.y,
    ),
    west = sideRuns(
      tall.filter((c) => c.x < d.x).map((c) => ({ t0: c.y - k.y, t1: c.y + c.h - k.y })),
      d.x - k.x,
    );
  return [
    ...north.map((r) => r.map(([t, o]): Pt => [k.x + t, k.y + o])),
    ...north.map((r) => r.map(([t, o]): Pt => [k.x + t, low - o])),
    ...west.map((r) => r.map(([t, o]): Pt => [k.x + o, k.y + t])),
    ...west.map((r) => r.map(([t, o]): Pt => [right - o, k.y + t])),
  ];
}
