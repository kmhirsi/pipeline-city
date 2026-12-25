/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
// The board drawing's copper: the buses' base strokes (the live layer lights the active ones), their vias and the pads they end on.

import type { Graphics } from 'pixi.js';
import { mix } from '@/core/render/ink';
import type { Scene } from './boardScene';
import { must } from './layout/geoBase';
import { tuneBump } from './layout/match';
import { isPowerRun, pairOffset, strandWidth, stretches } from './wiring/copper';
import { mkLane } from './wiring/lane';
import * as routes from './wiring/routes';
import { stitchVias } from './wiring/stitch';

/** A signal lane's pad: `w` wide. */
export interface PadLane {
  l: routes.Lane;
  w: number;
}

const ROUND = { cap: 'round', join: 'round' } as const;

type Points = routes.Lane['pts'];

interface Ink {
  width: number;
  color: string;
  alpha?: number;
  at?: number;
}

function lengthOf(pts: Points): number {
  let total = 0;
  let prev: Points[number] | undefined;
  for (const q of pts) {
    if (prev) {
      total += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
    }
    prev = q;
  }
  return total;
}

function trail(g: Graphics, pts: Points): void {
  for (const [i, [x, y]] of pts.entries()) {
    if (i === 0) {
      g.moveTo(x, y);
    } else {
      g.lineTo(x, y);
    }
  }
}

/** The strands of a lane as they lie on the board, bends rounded: one line a stretch, two for a pair. */
function strandsOf(l: routes.Lane, pair: number): Points[] {
  const parts = stretches(l);
  const offsets = pair === 0 ? [0] : [-pair, pair];
  return parts.flatMap(({ pts: part }, pi) =>
    offsets.map((off, k) => {
      const pts = off === 0 ? part : routes.offsetLine(part, off);
      // a pair's skew-tuning bump: one strand of the pair (alternating from lane to lane) steps out and back on the last stretch before the pad
      return pair !== 0 && pi === parts.length - 1 && k === Math.floor(l.ph / 37) % 2
        ? tuneBump(pts, Math.max(0, lengthOf(pts) - 90), off < 0 ? -1 : 1)
        : pts;
    }),
  );
}

function padPoly(g: Graphics, { l, w }: PadLane, end: 0 | 1): void {
  const n = l.pts.length,
    a = must(end === 0 ? l.pts[1] : l.pts[n - 2], 'lane point'),
    p = must(end === 0 ? l.pts[0] : l.pts[n - 1], 'lane end');
  const dx = p[0] - a[0],
    dy = p[1] - a[1],
    d = Math.hypot(dx, dy) || 1,
    ux = dx / d,
    uy = dy / d,
    nx = -uy,
    ny = ux;
  const L = 34;
  g.poly([
    p[0] - ux * L * 0.5 + (nx * w) / 2,
    p[1] - uy * L * 0.5 + (ny * w) / 2,
    p[0] + ux * L * 0.5 + (nx * w) / 2,
    p[1] + uy * L * 0.5 + (ny * w) / 2,
    p[0] + ux * L * 0.5 - (nx * w) / 2,
    p[1] + uy * L * 0.5 - (ny * w) / 2,
    p[0] - ux * L * 0.5 - (nx * w) / 2,
    p[1] - uy * L * 0.5 - (ny * w) / 2,
  ]);
}

/** A plated pad across each end of every signal lane (34 long, along the lane's last stretch). */
export function drawPads(g: Graphics, lanes: PadLane[], color: string): void {
  for (const lane of lanes) {
    for (const end of [0, 1] as const) {
      // (a lane that dives at its pin has no pad on the surface)
      if (end === 0 && (lane.l.hops?.[0]?.[0] ?? 99) < 20) {
        continue;
      }
      padPoly(g, lane, end);
    }
  }
  g.fill({ color, alpha: 0.9 });
}

const lanesOf = (b: routes.Bus): routes.Lane[] => [...b.lanes, ...(b.taps?.flatMap((t) => t.lanes) ?? [])];

/** One pass over the strands: a stroke `width` wide, moved by `at` on both axes (the light comes from the top left). */
function pass(g: Graphics, strands: Points[], { at = 0, ...ink }: Ink): void {
  for (const s of strands) {
    trail(g, at === 0 ? s : s.map(([x, y]) => [x + at, y + at]));
  }
  g.stroke({ ...ink, ...ROUND });
}

/** The copper's colour under the mask: the mask a shade off, a little warmer (too little to turn to metal: `artfinish.ts`). */
const underMask = (tone: string): string => mix(tone, '#c98f62', 0.1);

/**
 * Copper under the mask: each trace in a narrow clear moat through the plane, as wide as its role asks (`copper.ts`; a pair is two tight strands). It
 * stands off the board a little: a shaded edge away from the light, a lit one toward it.
 */
function drawBus({ g, P }: Scene, b: routes.Bus, far: boolean): void {
  const power = isPowerRun(b.id),
    w = strandWidth(b),
    tone = underMask(power ? mix(P.pour, P.trace, 0.55) : mix(P.trace, P.tent, 0.35));
  if (far && !power) {
    // (one line a lane, wide enough for the far textures' pixels)
    const lines = lanesOf(b).flatMap((l) => strandsOf(l, 0));
    pass(g, lines, { width: b.w * 0.85, color: tone, alpha: 0.75 });
    return;
  }
  const strands = lanesOf(b).flatMap((l) => strandsOf(l, pairOffset(b))),
    edge = power ? 2.2 : 0.8;
  pass(g, strands, { width: w + (power ? 12 : 5), color: mix(P.board, '#000000', 0.18), alpha: 0.85 });
  pass(g, strands, { width: w, at: edge, color: mix(P.board, '#000000', 0.5), alpha: 0.7 });
  pass(g, strands, { width: w, color: mix(tone, '#ffffff', 0.16) });
  pass(g, strands, { width: w - edge, at: edge / 2, color: tone });
}

/** The gap between two vias of a power run's rows (units). */
const ROW_STEP = 46;

/** The vias of the wide runs: two rows along the edges that tie the run to its plane below. */
function powerVias({ g, P }: Scene, b: routes.Bus, drill: string): void {
  const rows = lanesOf(b).flatMap((l) =>
    stretches(l).flatMap(({ pts }) => [-0.3, 0.3].map((k) => mkLane(routes.offsetLine(pts, k * b.w)))),
  );
  const vias = rows.flatMap((r) =>
    Array.from({ length: Math.max(0, Math.floor((r.len - 30) / ROW_STEP)) }, (_, i) =>
      routes.pointAt(r, 30 + i * ROW_STEP),
    ),
  );
  for (const [rad, color] of [
    [3.8, P.tent],
    [1.8, drill],
  ] as const) {
    for (const [x, y] of vias) {
      g.circle(x, y, rad);
    }
    g.fill({ color });
  }
}

/** A via at each end of every hop (the lane dives under what it crosses), the mask over it. */
function hopVias({ g, P }: Scene, lanes: routes.Lane[], drill: string): void {
  for (const l of lanes) {
    for (const s of (l.hops ?? []).flat()) {
      const [x, y] = routes.pointAt(l, s);
      g.circle(x, y, 8).fill({ color: P.tent });
      g.circle(x, y, 3.4).fill({ color: drill });
    }
  }
}

/** The ground stitching through the free plane. */
function groundVias({ g, P, geo }: Scene, lanes: routes.Lane[], drill: string): void {
  const vias = stitchVias(geo, lanes);
  for (const [x, y] of vias) {
    g.circle(x, y, 6);
  }
  g.fill({ color: P.tent, alpha: 0.5 });
  for (const [x, y] of vias) {
    g.circle(x, y, 2.4);
  }
  g.fill({ color: drill });
}

/**
 * The buses and their vias. Returns the buses and the signal lanes whose pads are drawn last, over the parts (`drawPads`).
 * `far`: for the far textures a thin trace is lost, so each lane is a wider, softer band of the same tone.
 */
export function drawCopper(sc: Scene, far: boolean): { buses: routes.Bus[]; pads: PadLane[] } {
  const buses = routes.buildBuses();
  const pads: PadLane[] = [];
  const drill = mix(sc.P.board, '#000000', 0.5);
  // (the slots' 12 V rail runs on an inner layer: nothing on the surface, the power lens still shows it)
  const surface = buses.filter((b) => b.id !== 'pwrpcie');
  for (const b of surface) {
    drawBus(sc, b, far);
    if (!isPowerRun(b.id)) {
      pads.push(...lanesOf(b).map((l) => ({ l, w: b.pad ?? Math.min(b.w * 1.9, 20) })));
    } else if (!far) {
      powerVias(sc, b, drill);
    }
  }
  for (const b of surface) {
    hopVias(sc, lanesOf(b), drill);
  }
  if (!far) {
    groundVias(
      sc,
      buses.flatMap((b) => lanesOf(b)),
      drill,
    );
  }
  return { buses, pads };
}
