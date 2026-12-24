// A landmark's spire on its top tier (`crown.ts`): the tower's own glass carried on up as a slim blade that tapers and ends in a slanted cut,
// a line of light up each of its edges, its head a lantern of lit glass, and a needle with rings of light over it.
import { STYLES } from '../plan';
import { inset, Kind, sized, Wide } from './basics';
import { facade, unlit } from './crowning';
import type { Crowning, Tips } from './crowntypes';
import { lathe, skin } from './skin';
import type { Rect, V3 } from './types';

/** The blade's rings from its foot up: how far up each is (of its height), and its width and depth there (of its foot's). */
const PROFILE = [
  [0, 1, 1],
  [0.46, 0.66, 0.88],
  [0.84, 0.36, 0.74],
  [1, 0.26, 0.68],
] as const;
/** The blade's height, the cut's rise across its head, and the needle's length: each of the tower's height. */
const HIGH = 0.23,
  CUT = 0.035,
  NEEDLE = 0.085;
const GLASS = STYLES.glass;
/** The ring from which the head is a lantern of lit glass. */
const HEAD = 2;

/** The blade's rings of four corners over the rect r from y0 up `high`; the last is cut at a slant, `cut` higher on its west side. */
function ringsOf(r: Rect, [y0, high, cut]: readonly [number, number, number]): V3[][] {
  const cx = (r.x0 + r.x1) / 2,
    cz = (r.z0 + r.z1) / 2,
    wide = r.x1 - r.x0 >= r.z1 - r.z0;
  return PROFILE.map(([up, slim, deep], i): V3[] => {
    // (the blade narrows the most across its shorter side)
    const hx = ((r.x1 - r.x0) / 2) * (wide ? deep : slim),
      hz = ((r.z1 - r.z0) / 2) * (wide ? slim : deep),
      y = y0 + high * up,
      more = i === PROFILE.length - 1 ? cut : 0;
    return [
      [cx - hx, y + more, cz + hz],
      [cx + hx, y, cz + hz],
      [cx + hx, y, cz - hz],
      [cx - hx, y + more, cz - hz],
    ];
  });
}

/** A line of light up one edge of the blade (its corner k in each ring): metal by day. It holds a pixel's width far off. */
function rib({ m, b }: Crowning, rings: readonly (readonly V3[])[], [k, light]: readonly [number, number]): void {
  const mids = rings.map((ring): V3 => ring[k] ?? [0, 0, 0]),
    half = 0.45;
  m.set(light, Kind.Led, { seed: b.seed % 991, look: [0, 0, 0, 0], refl: 1 });
  skin(
    m,
    mids.map(([x, y, z]): V3[] => [
      [x, y, z + half],
      [x + half, y, z],
      [x, y, z - half],
      [x - half, y, z],
    ]),
    mids,
  );
}

/** The needle from the head's middle at y up `long`, of pale metal, and three rings of light up it. Its tip. */
function needle({ m, b }: Crowning, [cx, y, cz]: V3, [long, light]: readonly [number, number]): V3 {
  m.set(0xa9_ae_b4, Kind.Plain, { look: [cx, 0, cz, Wide.Across] });
  lathe(
    m,
    [cx, cz],
    [
      [0.95, y - 1.5],
      [0.28, y + long],
    ],
  );
  for (const [k, s] of [
    [0.16, 2.4],
    [0.36, 1.9],
    [0.56, 1.4],
  ] as const) {
    const ry = y + long * k;
    m.set(light, Kind.Led, { seed: b.seed % 991, look: [cx, ry + 0.4, cz, Wide.All] }).box(
      sized([cx, cz], [s, s]),
      [ry, ry + 0.8],
      { top: true },
    );
  }
  return [cx, y + long, cz];
}

/**
 * A spire of glass: the tower's walls go on up as a blade that narrows to a slanted cut. Its head is a lantern lit in the tower's light,
 * a line of the same light runs up each edge, and a needle with rings of light carries the beacon. Its tips: the needle's, then the cut's
 * high corner.
 */
export function spire(c: Crowning): Tips {
  const {
      m,
      b,
      top: { t, h, cx, cz },
      foot,
    } = c,
    light = b.light ?? c.glow ?? 0xf1_f4_ff,
    high = h * HIGH,
    cut = h * CUT,
    r = inset(t, 0.6),
    rings = ringsOf(r, [foot, high, cut]),
    head = rings[HEAD]?.[0]?.[1] ?? foot,
    last = rings.at(-1) ?? [];
  // the blade is a curtain wall of dark glass on any tower, in the floodlights `facade` sets for the tower's own walls
  facade(c, [foot, foot + high]);
  m.set(0x2c_31_38, Kind.Facade, {
    tint: 0x42_5c_72,
    seed: (b.seed % 997) + 0.61,
    look: [GLASS.bay, GLASS.storey, GLASS.win[0], GLASS.win[1]],
    refl: GLASS.refl,
  });
  skin(m, rings.slice(0, HEAD + 1));
  unlit(m);
  m.set(light, Kind.Crown, { seed: b.seed, look: [2.4, head, foot + high + cut - head, 1.5] });
  skin(m, rings.slice(HEAD));
  // the cut's own face, of metal (its slope is slight: it is drawn as a roof's flat)
  const [p0, p1, p2, p3] = last;
  if (p0 && p1 && p2 && p3) {
    m.set(0x8b_90_96, Kind.Plain).quad(
      [p0, p1, p2, p3],
      [0, 1, 0],
      [
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    );
  }
  for (const k of [0, 1, 2, 3]) {
    rib(c, rings, [k, light]);
  }
  const tip = needle(c, [cx, foot + high + cut / 2, cz], [h * NEEDLE, light]);
  return { at: [tip, ...(p0 ? [p0] : [])], open: false };
}
