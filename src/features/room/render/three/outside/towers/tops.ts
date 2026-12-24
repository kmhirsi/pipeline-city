// A tower's flat tops (`crown.ts`): the lift's overrun by its cooling towers and a window-washing rig; a plant block set back; two blocks of
// two heights; a screen round the plant; a last stage set back. Most towers end in one of them.
import type { Color } from 'three';
import { STYLES } from '../plan';
import { inset, Kind, sized, Wide } from './basics';
import { block, louvres, placed, rod, stage, tipOf, toward, walls } from './crowning';
import type { Crowning, Span, Tips } from './crowntypes';
import { PARAPET } from './roof';
import { midOf } from './roofing';
import type { Rect } from './types';

/** Past this (m) a far block at Low keeps no flat top: its flat roof stands for it. Past `FAR` no building keeps a flat roof's plant. */
const LOW_FLAT = 1800,
  FAR = 3600;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The part two rects share. */
const shared = (a: Rect, b: Rect): Rect => ({
  x0: Math.max(a.x0, b.x0),
  x1: Math.min(a.x1, b.x1),
  z0: Math.max(a.z0, b.z0),
  z1: Math.min(a.z1, b.z1),
});

/** A plant room's paint: dark anodized metal, or pale aluminium, each a little of the tower's own colour. */
const plantPaint = ({ b, own }: Crowning): Color =>
  own() < 0.5 ? toward(b, 0x4b_50_56, 0.72) : toward(b, 0xae_b2_b6, 0.58);

/** A roof with no top of its own: its tip is its parapet. */
export function bare({ top: { h, cx, cz } }: Crowning): Tips {
  return tipOf(cx, h + PARAPET, cz);
}

/** A plant room of louvres under a solid band and its top; far off, the louvres run to the top. */
function louvred(c: Crowning, [r, y0, y1]: Span, paint: Color): void {
  if (c.fine) {
    block(c, [r, y1 - 0.7, y1], paint);
    louvres(c.m, [r, y0, y1 - 0.7], paint);
    return;
  }
  louvres(c.m, [r, y0, y1], paint);
  c.m.set(paint, Kind.Plain).top(r, y1);
}

/** A row of n cooling towers along the roof's edge (`side`: which one): pale casings under a dark fan stack; near, their louvres. */
function coolers(c: Crowning, n: number, side: boolean): void {
  const {
      m,
      top: { t, h },
      own,
      close,
    } = c,
    row = placed(inset(t, 1.6), [n * 3.5 - 0.5, 3], [own(), side ? 1 : 0]),
    wide = row.x1 - row.x0 >= row.z1 - row.z0,
    casing = toward(c.b, 0xb9_bc_bd, 0.8);
  for (let i = 0; i < n; i++) {
    const unit: Rect = wide
        ? { ...row, x0: row.x0 + i * 3.5, x1: row.x0 + i * 3.5 + 3 }
        : { ...row, z0: row.z0 + i * 3.5, z1: row.z0 + i * 3.5 + 3 },
      ch = 2.9 + ((i * 7) % 3) * 0.2;
    if (unit.x1 > row.x1 + 0.01 || unit.z1 > row.z1 + 0.01) {
      break;
    }
    m.set(casing, Kind.Plain).box(unit, [h, h + ch], { top: true });
    m.set(0x3a_3d_40, Kind.Plain).box(inset(unit, 0.6), [h + ch, h + ch + 0.7], { top: true });
    if (close) {
      louvres(m, [inset(unit, -0.03), h + 0.5, h + ch - 0.8], casing);
    }
  }
}

/** A window-washing rig by the parapet: its car, its post, and its jib out over the street. */
function rig({ m, top: { t, h }, own }: Crowning, side: boolean): void {
  const u = 0.15 + own() * 0.7,
    v = side ? 0 : 1,
    car = placed(inset(t, 0.6), [2.6, 1.7], [u, v]),
    [x, z] = midOf(car),
    jib = placed(inset(t, -2.4), [0.42, 6], [u, v]);
  m.set(0xc4_c7_c9, Kind.Plain).box(car, [h + 0.2, h + 1.7], { top: true });
  m.set(0x8d_91_96, Kind.Plain).box(sized([x, z], [0.6, 0.6]), [h + 1.7, h + 3.5]);
  m.set(0xc4_c7_c9, Kind.Plain, { look: [x, h + 3.7, z, Wide.Up] }).box(jib, [h + 3.5, h + 3.9], { top: true });
}

/** A flat roof's plant: the lift's overrun, on some a slim aerial on it, and nearer a row of cooling towers and a window-washing rig. */
export function flat(c: Crowning): Tips {
  const {
      b,
      top: { t, h },
      short,
      long,
      k,
      own,
    } = c,
    side = own() < 0.5,
    oh = (3.4 + own() * 2.8) * k,
    over = placed(
      inset(t, 1.6),
      [clamp(long * 0.26, 4, 11), clamp(short * 0.42, 3.5, 9)],
      [0.1 + own() * 0.8, side ? 0.06 : 0.94],
    ),
    n = 2 + Math.floor(own() * 3),
    paint = toward(b, 0x8f_93_97, 0.6);
  if (c.low || c.away >= FAR || short < 7) {
    return bare(c);
  }
  block(c, [over, h, h + oh], paint);
  if (c.close) {
    louvres(c.m, [inset(over, -0.04), h + oh * 0.5, h + oh * 0.82], paint);
  }
  if (c.fine && short >= 13) {
    coolers(c, n, side);
  }
  if (c.close) {
    rig(c, side);
  }
  // (on one flat roof in two a slim aerial on the overrun: a plain flat top has a line of its own against the sky)
  const [x, z] = midOf(over),
    whip = own() < 0.5 ? (5 + own() * 5) * k : 0;
  if (whip > 0) {
    rod(c.m, [x, h + oh, z], [whip, 0.4]);
  }
  return tipOf(x, h + oh + whip, z);
}

/** A plant block set back from the walls and off the roof's middle: of louvres, or solid with a band of them; on some a lower skirt round it; near, a hatch and a slim aerial at one end of it. */
export function penthouse(c: Crowning): Tips {
  const {
      m,
      top: { t, h },
      short,
      long,
      k,
      own,
    } = c,
    ph = clamp((4.5 + own() * 4.5) * k, 4, 15),
    main = placed(
      inset(t, clamp(short * 0.1, 1.8, 3.5)),
      [long * (0.46 + own() * 0.26), short * (0.5 + own() * 0.24)],
      [own(), own()],
    ),
    slats = own() < 0.5,
    paint = plantPaint(c),
    skirt = own() < 0.4,
    hat = placed(inset(main, 0.8), [long * 0.16, short * 0.2], [own() < 0.5 ? 0 : 1, own()]),
    hh = (2.2 + own() * 1.6) * k,
    round = inset(main, -clamp(short * 0.08, 1.2, 3));
  if (c.low && c.away >= LOW_FLAT) {
    return bare(c);
  }
  if (slats) {
    louvred(c, [main, h, h + ph], paint);
  } else {
    block(c, [main, h, h + ph], paint);
  }
  if (!slats && c.close) {
    louvres(m, [inset(main, -0.04), h + ph * 0.3, h + ph * 0.72], paint);
  }
  if (skirt && !c.low) {
    block(c, [shared(round, inset(t, 1.2)), h, h + ph * 0.42], paint);
  }
  // on it, off its middle, a low hatch and a slim aerial (a smaller block in the middle of the first was an old tower's lantern far off)
  const [x, z] = midOf(c.fine ? hat : main),
    up = c.fine ? hh * 2.2 : 0;
  if (c.fine) {
    block(c, [hat, h + ph, h + ph + 0.7], paint.clone().multiplyScalar(0.85));
    rod(m, [x, h + ph + 0.7, z], [up - 0.7, 0.4]);
  }
  return tipOf(x, h + ph + up, z);
}

/** Two blocks side by side along the roof: the lifts' tall, slim overrun, and a lower, wider plant room of louvres. */
export function blocks(c: Crowning): Tips {
  const {
      top: { t, h },
      short,
      long,
      k,
      own,
    } = c,
    r = inset(t, clamp(short * 0.08, 1.5, 3)),
    flip = own() < 0.5,
    lt = 0.22 + own() * 0.1,
    ll = 0.34 + own() * 0.14,
    a = own() * (1 - lt - ll),
    at = (u: number): number => (flip ? 1 - u : u),
    tall = placed(r, [long * lt, short * (0.46 + own() * 0.2)], [at(a / (1 - lt)), own()]),
    wide = placed(r, [long * ll, short * (0.58 + own() * 0.24)], [at((a + lt) / (1 - ll)), own()]),
    th = (7.5 + own() * 5) * k,
    wh = (3.6 + own() * 2.2) * k,
    paint = plantPaint(c);
  if (c.low && c.away >= LOW_FLAT) {
    return bare(c);
  }
  block(c, [tall, h, h + th], toward(c.b, 0x9a_9e_a2, 0.5));
  louvred(c, [wide, h, h + wh], paint);
  const [x, z] = midOf(tall);
  return tipOf(x, h + th, z);
}

/**
 * A screen round the roof's plant, open inside: a glass tower's own walls carried on up, or panels or louvres of metal, some set in from
 * the walls. A lit one has a line of light under its rim. Its beacons stand on two of its corners.
 */
export function screen(c: Crowning): Tips {
  const {
      m,
      b,
      top: { t, h },
      k,
      own,
      glow,
    } = c,
    y1 = h + (4 + own() * 4.5) * k,
    set = own() < 0.4 ? 0.8 + own() * 1.2 : 0,
    slats = own() < 0.5,
    r = inset(t, set),
    y0 = set > 0 ? h : c.foot,
    paint = toward(b, 0x8a_90_96, 0.45);
  if (c.low) {
    return bare(c);
  }
  if (b.style === 'glass' && set === 0) {
    walls(c, r, [y0, y1]);
    m.set(toward(b, 0xb4_b9_be, 0.5), Kind.Plain).box(inset(r, -0.1), [y1 - 0.3, y1 + 0.05]);
  } else if (slats) {
    louvres(m, [r, y0, y1], paint);
  } else {
    m.set(paint, Kind.Plain).box(r, [y0, y1]);
  }
  if (c.close) {
    m.set(paint.clone().multiplyScalar(0.8), Kind.Plain).box(inset(r, 0.4), [h, y1], { inward: true });
    m.ring(inset(r, -0.1), 0.5, y1 + 0.05);
  }
  if (glow !== undefined) {
    m.set(glow, Kind.Led, { seed: b.seed % 991, look: [0, y1 - 0.5, 0, Wide.Up] }).box(inset(r, -0.14), [
      y1 - 0.8,
      y1 - 0.2,
    ]);
  }
  return {
    at: [
      [r.x0 + 0.7, y1, r.z1 - 0.7],
      [r.x1 - 0.7, y1, r.z0 + 0.7],
    ],
    open: false,
  };
}

/** A last stage set back from the walls, a storey or three of the tower's own; on some a plant block over it. */
export function cap(c: Crowning): Tips {
  const {
      b,
      top: { t, h },
      short,
      long,
      k,
      own,
    } = c,
    r = inset(t, clamp(short * (0.1 + own() * 0.07), 1.6, 5)),
    y1 = h + Math.max(1, Math.round((1 + own() * 2.2) * k)) * STYLES[b.style].storey,
    hat = own() < 0.55 && !c.low,
    over = placed(inset(r, 1.5), [long * 0.3, short * 0.3], [own(), own()]),
    hh = (2.4 + own() * 2) * k,
    paint = plantPaint(c);
  if (c.low && c.away >= LOW_FLAT) {
    return bare(c);
  }
  stage(c, r, [h, y1]);
  if (hat) {
    block(c, [over, y1, y1 + hh], paint);
  }
  const [x, z] = midOf(hat ? over : r);
  return tipOf(x, y1 + (hat ? hh : 0), z);
}
