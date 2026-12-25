// The desk chair's back (chair3d.ts): moulded foam under the seat's woven cover, front and rear, as an upholstered task chair has it. Seen
// from behind it has a waist and wide round shoulders; from the side it stands upright at the lumbar and leans back above it; from above it
// wraps round the sitter. Its edge is a full round, the two panels sewn there on a piped seam. The yoke carries it (chairyoke.ts). In the
// chair's frame: millimetres, y up from the floor, the sitter facing -z.
import { Group, Mesh } from 'three';
import type * as threeTypes from 'three';
import { kept, place } from '@/core/render/three/geometry';
import { cloth } from '@/core/render/three/materials';
import { mix, smooth, sp, surface } from './chairkit';
import type * as kitTypes from './chairkit';
import { woven } from './furniture/textures';

type P2 = kitTypes.P2;

/**
 * The back seen from behind: its lower edge above the floor, its height, its half width at the shoulders and at its foot, how far its
 * waist draws in, how far its top falls toward the shoulders, and its outline's roundness (1 an ellipse, toward 0 a box).
 */
export const BACK = { y: 592, h: 468, top: 236, foot: 206, waist: 5, crown: 12, round: 0.46 } as const;
/**
 * The back seen from the side and from above: its middle layer's depth at the lumbar (`at`, above its lower edge), its lean above and below
 * that (depth a millimetre of height) and how round the turn between is; how far its sides come forward round the sitter, at its foot and
 * at its top.
 */
const LINE = { z: 255, at: 120, lean: 0.27, knee: 80, wrap: [46, 30] } as const;
/**
 * The cushion: its front's and its rear's thickness from the seam, the round of its edge, the lumbar's swell (its height above the lower
 * edge and its spread), how much fuller the front and the rear are in the middle, the piped seam's radius, and how much thicker the rear is
 * behind the lumbar (its middle stays straight there, as the shell under the cover is: the yoke's plate lies on it).
 */
const PAD = {
  front: 26,
  rear: 22,
  edge: 24,
  lumbar: 9,
  lumbarAt: 125,
  spread: 85,
  full: 5,
  dome: 6,
  pipe: 3.4,
  fill: 17,
} as const;
/**
 * The front's sewn channel, between its border and its middle panel: how far out of the middle it runs and its half width (shares of the
 * outline), and its depth.
 */
const TUCK = { at: 0.76, half: 0.02, deep: 2.6 } as const;
/** The share of the outline the edge's round takes, and where the flat begins. */
const EDGE = PAD.edge / BACK.foot,
  FLAT = 1 - EDGE;
/** The points round the outline (they start under its middle, where the seam's join shows least), and the sides of the piped seam. */
const AROUND = 96,
  PIPE_SIDES = 6;

/** The half width at the share `yy` of the height. */
const half = (yy: number): number =>
  mix(BACK.foot, BACK.top, smooth(0.05, 0.85, yy)) - BACK.waist * Math.exp(-(((yy - 0.3) / 0.2) ** 2));

/** A place on the back: `k` of the way out of its middle (1 on the outline) at `t` round it. Its x across and its height above the lower edge. */
export function spot(k: number, t: number): P2 {
  const u = k * sp(Math.cos(t), BACK.round),
    yy = (k * sp(Math.sin(t), BACK.round) + 1) / 2;
  return [u * half(yy), yy * BACK.h - BACK.crown * u * u * smooth(0.5, 1, yy)];
}

/** How far out of the middle the place (x, h) is: 0 there, 1 on the outline (`spot` the other way, the crown left out). */
function reach(x: number, h: number): number {
  const yy = Math.min(1, Math.max(0, h / BACK.h)),
    e = 2 / BACK.round;
  return (Math.abs(x / half(yy)) ** e + Math.abs(2 * yy - 1) ** e) ** (1 / e);
}

/** The depth (z, toward the rear) of the back's middle layer at (x, h): upright at the lumbar, leaning back above it, wrapped round the sitter. */
function midZ(x: number, h: number): number {
  const line = LINE.lean * (Math.hypot(h - LINE.at, LINE.knee) - LINE.knee),
    wrap = mix(LINE.wrap[0], LINE.wrap[1], h / BACK.h) * (x / BACK.top) ** 2;
  return LINE.z + line - wrap;
}

/** The share of a panel's thickness at `k`: none on the seam, all of it past the edge's round. */
const rise = (k: number): number => (k <= FLAT ? 1 : Math.sqrt(Math.max(0, 1 - ((k - FLAT) / EDGE) ** 2)));
/** How full a panel's middle is at `k`: 1 at the middle, 0 from the edge's round out. */
const dome = (k: number): number => Math.max(0, 1 - (k / FLAT) ** 2);

/** The depth of the front panel at (x, h), `k` of the way out: the lumbar swells toward the sitter, the sewn channel draws the cover in. */
function frontZ(k: number, [x, h]: P2): number {
  const lumbar = PAD.lumbar * Math.exp(-(((h - PAD.lumbarAt) / PAD.spread) ** 2)) * (1 - 0.5 * (x / BACK.top) ** 2),
    tuck = TUCK.deep * Math.exp(-(((k - TUCK.at) / TUCK.half) ** 2));
  return midZ(x, h) - rise(k) * (PAD.front + lumbar) - PAD.full * dome(k) + tuck;
}

/** The depth of the rear panel at (x, h), `k` of the way out: thicker behind the lumbar, most in its middle. */
function rearZ(k: number, [x, h]: P2): number {
  const fill = PAD.fill * Math.exp(-(((h - PAD.lumbarAt) / PAD.spread) ** 2)) * (1 - (x / BACK.top) ** 2);
  return midZ(x, h) + rise(k) * (PAD.rear + fill) + PAD.dome * dome(k);
}

/**
 * The depth of the back's rear face at (x, h), the round of its edge left out (so it goes on under the back): what is bolted to the back
 * lies on this, and stays straight where the edge rounds away from it.
 */
export const rearAt = (x: number, h: number): number => rearZ(Math.min(FLAT, reach(x, h)), [x, h]);

/** A quarter round in `n` steps: each step's share of the round across (0 to 1). */
const quarter = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => 1 - Math.cos((i / n) * (Math.PI / 2)));

/** The rings of a panel, each its share of the outline: from the seam round the edge, then in to the middle. The front has its channel's. */
const ROUND = quarter(5).map((across) => 1 - EDGE * across),
  MIDDLE = [0.58, 0.42, 0.27, 0.13, 0],
  REAR_RINGS = [...ROUND, 0.74, ...MIDDLE],
  FRONT_RINGS = [...ROUND, ...[2, 1, 0, -1, -2].map((i) => TUCK.at + i * TUCK.half), ...MIDDLE];
/** The places round the outline, the first again at the end: the way the rear panel runs, and the front. */
const TURNS = Array.from({ length: AROUND + 1 }, (_, j) => -Math.PI / 2 + (j / AROUND) * Math.PI * 2),
  BACK_TURNS = TURNS.toReversed();

/** The piped seam: a cord round the outline on the middle layer, a little proud of the edge's round. */
function piping(): threeTypes.BufferGeometry {
  const sides = Array.from({ length: PIPE_SIDES + 1 }, (_, i) => -(i / PIPE_SIDES) * Math.PI * 2);
  return surface(TURNS, sides, (t, f) => {
    const [x, h] = spot(1, t),
      [ax, ah] = spot(1, t - 0.01),
      [bx, bh] = spot(1, t + 0.01),
      l = Math.hypot(bx - ax, bh - ah) || 1,
      // (the way out of the outline, in the back's plane)
      out = [(bh - ah) / l, -(bx - ax) / l] as const,
      r = 1 + PAD.pipe * Math.cos(f);
    return { p: [x + r * out[0], BACK.y + h + r * out[1], midZ(x, h) + PAD.pipe * Math.sin(f)] };
  });
}

const backWeave = kept(() => woven('#4c4f55', { repeat: [1, 1] }));
/** The chair's cover on its back: the seat's weave (`chairseat.ts`). */
const cover = (): threeTypes.Material => cloth(0xff_ff_ff, { ...backWeave(), sheenColor: 0x6a_6c_70 });

/** The back's cushion: its front panel, its rear panel and the piped seam between them, in one cloth. */
export function backPad(): Group {
  const m = cover(),
    front = surface(FRONT_RINGS, BACK_TURNS, (k, t) => {
      const at = spot(k, t);
      return { p: [at[0], BACK.y + at[1], frontZ(k, at)] };
    }),
    rear = surface(REAR_RINGS, TURNS, (k, t) => {
      const at = spot(k, t);
      return { p: [at[0], BACK.y + at[1], rearZ(k, at)] };
    });
  const g = new Group();
  for (const part of [front, rear, piping()]) {
    g.add(place(new Mesh(part, m)));
  }
  return g;
}
