// A tower's tiara (`crown.ts`): its piers carried on up past the roof to a ring beam, open to the sky between them, the roof's plant in the
// middle. Near, a fin at each bay; far off, the corners' piers and one fin a side; a far block at Low is closed. A lit one stands in its
// floodlights, a line of light round its beam. And a landmark's halo: the ring beam on four piers alone.
import type { Color } from 'three';
import { inset, Kind, Wide } from './basics';
import { block, floodlit, toward } from './crowning';
import type { Crowning, Tips } from './crowntypes';
import type { Mass } from './mass';
import type { Rect, UV, V3 } from './types';

const NO_UV: UV = [0, 0];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A flat ring at height y between a rect and the rect set in by k, turned down: a beam's soffit (`Mass.ring` is its top). */
function soffit(m: Mass, r: Rect, [k, y]: readonly [number, number]): void {
  const i = inset(r, k),
    down: V3 = [0, -1, 0],
    uvs = [NO_UV, NO_UV, NO_UV, NO_UV] as const,
    at = (x: number, z: number): V3 => [x, y, z];
  m.quad([at(i.x0, i.z1), at(i.x1, i.z1), at(r.x1, r.z1), at(r.x0, r.z1)], down, uvs);
  m.quad([at(i.x1, i.z1), at(i.x1, i.z0), at(r.x1, r.z0), at(r.x1, r.z1)], down, uvs);
  m.quad([at(i.x1, i.z0), at(i.x0, i.z0), at(r.x0, r.z0), at(r.x1, r.z0)], down, uvs);
  m.quad([at(i.x0, i.z0), at(i.x0, i.z1), at(r.x0, r.z1), at(r.x0, r.z0)], down, uvs);
}

/** A tiara's sizes: its rect, the heights of its foot and its beam's foot, how deep its fins are, how wide, and how far apart. */
interface Frame {
  r: Rect;
  y0: number;
  y1: number;
  deep: number;
  wide: number;
  gap: number;
}

/** The fins along the rect's four walls, `gap` apart, and a pier on each corner: each `deep` in from the wall. */
function fins(m: Mass, { r, y0, y1, deep, wide, gap }: Frame): void {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0,
    nx = Math.max(1, Math.round(w / gap)),
    nz = Math.max(1, Math.round(d / gap));
  for (let i = 1; i < nx; i++) {
    const x = r.x0 + (w * i) / nx;
    m.box({ x0: x - wide / 2, x1: x + wide / 2, z0: r.z1 - deep, z1: r.z1 }, [y0, y1]);
    m.box({ x0: x - wide / 2, x1: x + wide / 2, z0: r.z0, z1: r.z0 + deep }, [y0, y1]);
  }
  for (let i = 1; i < nz; i++) {
    const z = r.z0 + (d * i) / nz;
    m.box({ x0: r.x0, x1: r.x0 + deep, z0: z - wide / 2, z1: z + wide / 2 }, [y0, y1]);
    m.box({ x0: r.x1 - deep, x1: r.x1, z0: z - wide / 2, z1: z + wide / 2 }, [y0, y1]);
  }
  for (const [x, z] of [
    [r.x0, r.z0],
    [r.x1 - deep, r.z0],
    [r.x1 - deep, r.z1 - deep],
    [r.x0, r.z1 - deep],
  ] as const) {
    m.box({ x0: x, x1: x + deep, z0: z, z1: z + deep }, [y0, y1]);
  }
}

/** The frame in its metal: its fins and piers (a lit one's stand in its floodlights) up to its ring beam, the beam up to `head`; near, the beam's inner face and its soffit. */
function frame(c: Crowning, f: Frame, [metal, head]: readonly [Color, number]): void {
  const { m, glow } = c;
  if (glow === undefined) {
    m.set(metal, Kind.Plain);
  } else {
    floodlit(m, glow, [f.y0, (head - f.y0) * 1.4]);
  }
  fins(m, f);
  m.set(metal, Kind.Plain).box(f.r, [f.y1, head]);
  if (c.fine) {
    m.box(inset(f.r, f.deep), [f.y1, head], { inward: true });
    soffit(m, f.r, [f.deep, f.y1]);
  }
  if (c.close) {
    m.ring(f.r, f.deep, head);
  }
}

/** A line of light round the rect r, on a beam's face, at height y. */
function line({ m, b }: Crowning, r: Rect, [y, light]: readonly [number, number]): void {
  m.set(light, Kind.Led, { seed: b.seed % 991, look: [0, y, 0, Wide.Up] }).box(inset(r, -0.1), [y - 0.28, y + 0.28]);
}

/**
 * A halo round a landmark's crown: a ring beam over the rect r at y1, on four piers from y0, all in the floodlights of its own
 * light, a line of that light round the beam. Its beacons stand on two of its corners.
 */
export function halo(c: Crowning, r: Rect, [y0, y1, light]: readonly [number, number, number]): Tips {
  const { m } = c,
    deep = 1.3,
    beam = 2.2;
  floodlit(m, light, [y0, (y1 - y0) * 1.6]);
  fins(m, { r, y0, y1: y1 - beam, deep, wide: deep, gap: Infinity });
  floodlit(m, light, [y1 - beam * 2, beam * 6]);
  m.box(r, [y1 - beam, y1]);
  m.box(inset(r, deep), [y1 - beam, y1], { inward: true });
  soffit(m, r, [deep, y1 - beam]);
  m.ring(r, deep, y1);
  line(c, r, [y1 - beam / 2, light]);
  return {
    at: [
      [r.x0 + 0.7, y1, r.z1 - 0.7],
      [r.x1 - 0.7, y1, r.z0 + 0.7],
    ],
    open: false,
  };
}

/** An open frame over the roof: fins and corner piers up to a ring beam, the plant's block inside it. Its beacons stand on two of its corners. */
export function tiara(c: Crowning): Tips {
  const {
      m,
      b,
      top: { t, h },
      short,
      k,
      own,
      foot,
    } = c,
    high = clamp((7 + own() * 7) * k, 6, 20),
    beam = 0.9 + own() * 0.8,
    deep = 0.8 + own() * 0.5,
    gap = 2.8 + own() * 1.8,
    core = h + high * (0.4 + own() * 0.25),
    metal = toward(b, 0xc2_c6_ca, 0.6),
    y1 = foot + high,
    tips: Tips = {
      at: [
        [t.x0 + 0.7, y1, t.z1 - 0.7],
        [t.x1 - 0.7, y1, t.z0 + 0.7],
      ],
      open: false,
    };
  if (c.low) {
    m.set(metal, Kind.Plain).box(t, [foot, y1], { top: true });
    return tips;
  }
  block(c, [inset(t, clamp(short * 0.2, 3.5, 7)), h, core], toward(b, 0x4b_50_56, 0.7));
  // (far off a fin is under a pixel: fewer, wider ones keep the frame's grain)
  const wide = c.fine ? 0.45 : 1.1,
    apart = c.fine ? gap : Math.max(short, 12) / 2;
  frame(c, { r: t, y0: foot, y1: y1 - beam, deep, wide, gap: apart }, [metal, y1]);
  if (c.glow !== undefined) {
    line(c, t, [y1 - beam / 2, c.glow]);
  }
  return tips;
}
