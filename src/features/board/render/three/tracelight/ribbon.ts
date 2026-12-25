// The light's ribbon (docs/render/live.md "Activity"): every lit lane of a board as one mesh, a strip along the middle of its copper. A strip is wider
// than its trace, for the glow on the mask beside it; the shader (`shaders.ts`) sets the width, so a far trace never gets thinner than a pixel.
// Pure: numbers in, buffers out.
import { must } from '@/core/render/must';
import { stretches } from '../../wiring/copper';
import type { Lane, Pt } from '../../wiring/types';

type Stretch = ReturnType<typeof stretches>[number];

/** One lane that can light: its strand's half width and how far a pair's strands stand from the middle (0: one trace). */
export interface LitLane {
  lane: Lane;
  half: number;
  pair: number;
  /** In a bundle: the spacing it must show at to stay lit (`bundleGaps`). None: it always is. */
  gap?: number;
}

/** The buffers of the mesh. `side`: the way across and which side (-1, 1); `way`: arc length along the lane, past an end (-1, 0, 1), arc length in the stretch, the stretch's length; `look`: the lane's row, half width, pair offset, the most the strip may reach. */
export interface Ribbon {
  position: number[];
  side: number[];
  way: number[];
  look: number[];
  index: number[];
}

/** No limit on how far a strip reaches. */
const FREE = 1e4;

const unit = (a: Pt, b: Pt): Pt => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};

/** A joint of a strip: the way across it (longer at a bend, so the strip keeps its width) and how far it may reach on the inside of the bend. */
interface Joint {
  across: Pt;
  inner: number;
  /** The side (-1, 1) the bend turns to; 0 on a straight. */
  turn: number;
}

function joint(pts: readonly Pt[], i: number): Joint {
  const p = must(pts[i], 'ribbon point'),
    a = pts[i - 1],
    b = pts[i + 1],
    u = unit(a ?? p, a ? p : must(b, 'ribbon point')),
    v = b ? unit(p, b) : u,
    dot = Math.max(-0.5, u[0] * v[0] + u[1] * v[1]),
    k = 1 / (1 + dot),
    cross = u[0] * v[1] - u[1] * v[0];
  const across: Pt = [-(u[1] + v[1]) * k, (u[0] + v[0]) * k];
  if (!a || !b || Math.abs(cross) < 1e-3) {
    return { across, inner: FREE, turn: 0 };
  }
  // (past the bend's centre the strip would fold over itself)
  const step = Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1]));
  return { across, inner: (0.9 * step) / Math.abs(cross), turn: Math.sign(cross) };
}

/** Put one stretch of a lane in the buffers. World y is up, the layout's is down. */
function addStretch(out: Ribbon, st: Stretch, row: { row: number; half: number; pair: number }): void {
  const { pts } = st,
    n = pts.length,
    arcs = [0];
  for (let i = 1; i < n; i++) {
    const p = must(pts[i - 1], 'ribbon point'),
      q = must(pts[i], 'ribbon point');
    arcs.push(must(arcs.at(-1), 'arc') + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  // (a rounded corner is a little shorter than the lane's own: the arc lengths stretch to match)
  const total = must(arcs.at(-1), 'arc') || 1,
    scale = (st.to - st.from) / total,
    base = out.position.length / 3;
  for (const [i, p] of pts.entries()) {
    const { across, inner, turn } = joint(pts, i),
      arc = must(arcs[i], 'arc'),
      past = Number(i === n - 1) - Number(i === 0);
    for (const s of [-1, 1]) {
      out.position.push(p[0], -p[1], 0);
      out.side.push(across[0], -across[1], s);
      out.way.push(st.from + arc * scale, past, arc, total);
      out.look.push(row.row, row.half, row.pair, s === turn ? inner : 2 * inner);
    }
    if (i > 0) {
      const k = base + 2 * i;
      out.index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
}

export function ribbon(lanes: readonly LitLane[]): Ribbon {
  const out: Ribbon = { position: [], side: [], way: [], look: [], index: [] };
  for (const [row, { lane, half, pair }] of lanes.entries()) {
    for (const st of stretches(lane)) {
      addStretch(out, st, { row, half, pair });
    }
  }
  return out;
}
