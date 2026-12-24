// What tops a tower (`building.ts`): the top `../plancrown.ts` picked for it (`pieces.ts` has each one's builder), its red beacons, and on a
// few a light of its own at night; and a flat block's balconies. A top is its tower's silhouette: a far block at Low keeps its large pieces.
import { Color } from 'three';
import { GRID, rng, STYLES, topOf } from '../plan';
import type { Crown } from '../plancrown';
import { footOf, headOf, Kind, sized, Wide } from './basics';
import type { Crowning, Tips } from './crowntypes';
import { garden } from './garden';
import type { Mass } from './mass';
import { PIECES } from './pieces';
import { CLUTTER, PARAPET } from './roof';
import type { Building, Tier } from './types';

/** How far from the window a top has its second pieces (m): its copings, its fins, the plant on it. */
const FINE = 1800;
/**
 * A tower over `MARKED` has red beacons on its first two tips (a far block at Low: over `BEACONS_FAR`, on its first, as it had); one over
 * `TIPS` on each tip past the second, one over `CORNERS` on its roof's corners too; and one over `LIT_OVER` may wear a light of its own (m).
 * A beacon marks a height: with four on each roof of twenty storeys the night was a field of red dots, and the towers' own lights were lost
 * in it. From `BEACONS` up a tower draws its beacons' phases, built or not (the building's stream stays as it was).
 */
const BEACONS = 62,
  BEACONS_FAR = 110,
  MARKED = 85,
  TIPS = 150,
  CORNERS = 150,
  LIT_OVER = 90;
/** The crowns' own lights at night: white and warm gold (the most), and on a few a colour: green-blue, magenta, red. */
const GLOWS = [
  0xf1_f4_ff, 0xf1_f4_ff, 0xf1_f4_ff, 0xff_c4_7a, 0xff_c4_7a, 0xff_c4_7a, 0x58_f0_d8, 0xff_4a_c4, 0xff_44_3c,
] as const;
/** The tops that can wear a light of their own, and the share of each that does. */
const LIT: Partial<Record<Crown, number>> = {
  stepped: 0.3,
  slant: 0.4,
  fins: 0.55,
  tiara: 0.45,
  lantern: 0.7,
  mast: 0.5,
  cap: 0.14,
  screen: 0.2,
  notch: 0.3,
};

/** A flat block's balconies on its street side (z1): a slab out from each storey, its front of frosted glass. */
export function balconies(m: Mass, b: Building, t: Tier): void {
  const { storey } = STYLES[b.style],
    rail = new Color(0x5d_66_6e).lerp(new Color(b.frame), 0.25),
    x0 = t.x0 + 0.5,
    x1 = t.x1 - 0.5;
  for (let y = t.y0 + storey; y < t.y1 - 0.5; y += storey) {
    m.set(b.frame, Kind.Plain).box({ x0, x1, z0: t.z1, z1: t.z1 + 1.3 }, [y - 0.18, y], { top: true });
    m.set(rail, Kind.Plain).box({ x0, x1, z0: t.z1 + 1.22, z1: t.z1 + 1.3 }, [y, y + 1.05], { top: true });
  }
}

/** The crown's own light at night: a landmark's; a few other tall towers', by their top. Or none. */
function glowOf(b: Building, own: () => number): number | undefined {
  const pick = own(),
    which = Math.floor(own() * GLOWS.length);
  if (b.light !== undefined) {
    return b.light;
  }
  return topOf(b) > LIT_OVER && pick < (LIT[b.crown] ?? 0) ? GLOWS[which] : undefined;
}

/** The top to build on a building's top tier, as its pieces read it. */
function crowning(m: Mass, b: Building): Crowning {
  const t = headOf(b),
    h = topOf(b),
    foot = footOf(b),
    away = Math.hypot((foot.x0 + foot.x1) / 2 - GRID.av0, foot.z1),
    w = t.x1 - t.x0,
    d = t.z1 - t.z0,
    own = rng(b.seed ^ 0x70_95),
    low = m.lightsOnly;
  return {
    m,
    b,
    top: { t, h, cx: (t.x0 + t.x1) / 2, cz: (t.z0 + t.z1) / 2 },
    short: Math.min(w, d),
    long: Math.max(w, d),
    k: Math.min(1.7, Math.max(0.85, 0.7 + h / 370)),
    own,
    away,
    fine: !low && away < FINE,
    close: !low && away < CLUTTER,
    low,
    glow: glowOf(b, own),
    foot: low ? h : h + PARAPET,
  };
}

/**
 * A red beacon on each tip of a tower over `MARKED` (a far block: on the first; a tower under `TIPS`: on the first two); and on a tower over `CORNERS`, on each of
 * the roof's corners, where they are free. Their phases come from the building's stream, which draws the same whether a beacon is built or not.
 */
function beacons({ m, top: { t, h }, low }: Crowning, { at, open }: Tips, rand: () => number): void {
  for (const [i, [x, y, z]] of (low ? at.slice(0, 1) : at).entries()) {
    const seed = rand();
    if (h < MARKED || (i >= 2 && h < TIPS)) {
      continue;
    }
    m.set(0x40_08_08, Kind.Beacon, { seed, look: [x, y + 0.6, z, Wide.All] }).box(
      sized([x, z], [1.2, 1.2]),
      [y, y + 1.2],
      {
        top: true,
      },
    );
  }
  if (!open || low) {
    return;
  }
  for (const [x, z] of [
    [t.x0 + 1, t.z0 + 1],
    [t.x1 - 1, t.z1 - 1],
    [t.x0 + 1, t.z1 - 1],
    [t.x1 - 1, t.z0 + 1],
  ] as const) {
    const seed = rand();
    if (h < CORNERS) {
      continue;
    }
    m.set(0x40_08_08, Kind.Beacon, { seed, look: [x, h + PARAPET + 0.4, z, Wide.All] }).box(
      sized([x, z], [0.8, 0.8]),
      [h + PARAPET, h + PARAPET + 0.8],
      { top: true },
    );
  }
}

/** A tower's top on its top tier, and the red beacons of a tall one: on its tips, and on the roof's corners. */
export function crown(m: Mass, b: Building, rand: () => number): void {
  const c = crowning(m, b);
  // a top's own pieces are the silhouette: a far block keeps them (`Mass.silhouette`), with the tip's beacon on top
  m.silhouette = true;
  const tips = PIECES[b.crown](c);
  m.silhouette = false;
  if (c.top.h >= (c.low ? BEACONS_FAR : BEACONS)) {
    beacons(c, tips, rand);
  }
  if (!c.low) {
    garden(m, b, c.away);
  }
}
