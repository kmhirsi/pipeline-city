// A tower's rare tops (`crown.ts`): a cluster of aerials round a mast, two masts of two heights, and a lantern of glass lit at night. A
// landmark's are in its own light: its mast on a lantern of glass, its lantern in a halo (`tiara.ts`).
import { inset, Kind, sized, Wide } from './basics';
import { block, placed, rod, tipOf, toward } from './crowning';
import type { Crowning, Tips } from './crowntypes';
import { midOf } from './roofing';
import { halo } from './tiara';
import type { V3 } from './types';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A mast's base: its width and its height (m). Its shaft goes on up from it. */
const BASE = 3,
  BASE_UP = 6;

/** A mast's height over a roof at h (m), before its own share. */
const mastHigh = (h: number): number => 25 + h * 0.12;

/**
 * A mast on its base at (x, z) on the roof, `high` over it, its shaft w wide: near, two platforms up it; a landmark's in its floodlights,
 * with rings of light up it. Its tip.
 */
function pole(c: Crowning, [x, h, z]: V3, [high, w]: readonly [number, number]): V3 {
  const { m, b } = c;
  if (b.light === undefined) {
    m.set(0x9d_a2_a8, Kind.Plain);
  } else {
    m.set(b.light, Kind.Flood, { look: [0, h, BASE_UP, 0] });
  }
  m.box(sized([x, z], [BASE, BASE]), [h, h + BASE_UP], { top: true });
  m.set(0x9d_a2_a8, Kind.Plain, { look: [x, 0, z, Wide.Across] }).box(sized([x, z], [w, w]), [h + BASE_UP, h + high], {
    top: true,
  });
  if (c.fine) {
    m.set(0x7d_81_86, Kind.Plain);
    for (const s of [0.3, 0.52]) {
      m.box(sized([x, z], [w + 1.3, w + 1.3]), [h + high * s, h + high * s + 0.7], { top: true });
    }
  }
  // a landmark's mast: rings of light up it
  if (b.light !== undefined) {
    for (let i = 1; i <= 5; i++) {
      const y = h + BASE_UP + ((high - 8) * i) / 5;
      m.set(b.light, Kind.Led, { seed: b.seed % 991, look: [x, y + 0.45, z, Wide.All] }).box(
        sized([x, z], [2.2, 2.2]),
        [y, y + 0.9],
        { top: true },
      );
    }
  }
  return [x, h + high, z];
}

/** A landmark's mast, and a lit one, stands on a lantern of glass lit in its own light, under a cap. The cap's height. */
function plinth(c: Crowning, light: number): number {
  const {
      m,
      b,
      top: { t, h },
      short,
    } = c,
    r = inset(t, short * 0.27),
    y = h + clamp(short * 0.4, 9, 16);
  m.set(light, Kind.Crown, { seed: b.seed, look: [2.4, h, y - h, 1.5] }).box(r, [h, y], { top: true });
  block(c, [inset(r, -0.3), y, y + 1.1], toward(b, 0xc9_c6_bd, 0.15));
  return y + 1.1;
}

/** The side aerials of a mast's cluster: where each stands from the mast (of the roof's shorter side), and its height against the mast's. */
const AERIALS = [
  [0.24, -0.12, 0.58],
  [-0.2, 0.17, 0.4],
] as const;

/**
 * A cluster of aerials in the roof's middle: a mast on its base and two slim rods of two heights by it, a beacon on each. A landmark's
 * mast, and a lit one, stands alone on a lantern of lit glass.
 */
export function mast(c: Crowning): Tips {
  const {
      m,
      b,
      top: { h, cx, cz },
      own,
    } = c,
    high = mastHigh(h) * (0.7 + own() * 0.55),
    light = b.light ?? c.glow,
    // (a far block at Low keeps the mast alone)
    y = light === undefined || c.low ? h : plinth(c, light),
    at = [pole(c, [cx, y, cz], [high, 1.1])];
  if (!c.low && light === undefined) {
    for (const [u, v, k] of AERIALS) {
      const [x, z] = [cx + u * c.short, cz + v * c.short];
      rod(m, [x, h, z], [high * k, 0.5]);
      at.push([x, h + high * k, z]);
    }
  }
  return { at, open: true };
}

/** Two masts along the roof, the second lower and slimmer. */
export function twin(c: Crowning): Tips {
  const {
      top: { t, h, cx, cz },
      long,
      own,
    } = c,
    high = mastHigh(h) * (0.75 + own() * 0.45),
    less = 0.52 + own() * 0.2,
    off = long * (0.14 + own() * 0.08) * (own() < 0.5 ? 1 : -1),
    [dx, dz] = t.x1 - t.x0 >= t.z1 - t.z0 ? [off, 0] : [0, off];
  return {
    at: [pole(c, [cx + dx, h, cz + dz], [high, 1.1]), pole(c, [cx - dx, h, cz - dz], [high * less, 0.8])],
    open: true,
  };
}

/**
 * A lantern of glass over the roof under a cap in the frame's colour, on some a second, smaller one over one end of it; lit warm at night,
 * a lit crown's in its own colour, a landmark's the brighter, under a line of light and in a halo. (Its glass is the same near and far: a far block at Low
 * keeps it whole.)
 */
export function lantern(c: Crowning): Tips {
  const {
      m,
      b,
      top: { t, h },
      short,
      k,
      own,
    } = c,
    r = inset(t, clamp(short * 0.12, 2, 4.5)),
    lh = clamp((11 + own() * 9) * k, 10, 30),
    two = own() < 0.4,
    // (the second box stands over one end of the first, flush with it: a centred one was a cupola)
    r2 = placed(r, [c.long * (0.4 + own() * 0.15), short], [own() < 0.5 ? 0 : 1, 0.5]),
    light = b.light ?? c.glow ?? 0xff_c9_8f,
    boost = b.light === undefined ? 0 : 1.5,
    y1 = h + lh + 1.2,
    y2 = y1 + lh * 0.45,
    [x, z] = midOf(two ? r2 : r);
  m.set(light, Kind.Crown, { seed: b.seed, look: [2.4, h, lh, boost] }).box(r, [h, h + lh], { top: true });
  block(c, [inset(r, -0.3), h + lh, y1], toward(b, 0xc9_c6_bd, 0.15));
  if (b.light !== undefined) {
    m.set(b.light, Kind.Led, { seed: b.seed % 991, look: [0, h + lh + 0.6, 0, Wide.Up] }).box(inset(r, -0.36), [
      h + lh + 0.25,
      h + lh + 0.95,
    ]);
  }
  if (two) {
    m.set(light, Kind.Crown, { seed: b.seed, look: [2.4, y1, y2 - y1, boost] }).box(r2, [y1, y2], { top: true });
    block(c, [inset(r2, -0.3), y2, y2 + 1], toward(b, 0xc9_c6_bd, 0.15));
  }
  const tip = two ? y2 + 1 : y1;
  // a landmark's lantern stands in a halo, a ring beam on four piers round it and over it; so do some of the lit single ones
  if (b.light === undefined && (two || c.glow === undefined || own() < 0.5)) {
    return tipOf(x, tip, z);
  }
  return halo(c, inset(t, 0.3), [c.foot, tip + 5 * k, light]);
}
