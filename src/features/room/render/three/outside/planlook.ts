// What the city's buildings are made of (`plan.ts`): each style's walls and glass, and how many of each style the town has. A town of
// masonry: brick in reds, browns and buffs, limestone and cream, warm concrete; among it towers of green, blue, bronze and smoked glass.
// Pure.

/**
 * A building's facade: `glass` a curtain wall of tinted glass on slim mullions; `grid` an office's stone grid with deep windows; `tile` a
 * brick or tiled front with punched windows (a walk-up, a flat block, a brick tower); `band` ribbon windows between concrete bands, a flat
 * block's balconies on its street side. Each sets the bay's width and the storey's height.
 */
export type Style = 'glass' | 'grid' | 'tile' | 'band';
export const STYLES: Record<Style, { bay: number; storey: number; win: readonly [number, number]; refl: number }> = {
  glass: { bay: 1.5, storey: 3.9, win: [0.94, 0.84], refl: 0.85 },
  grid: { bay: 3, storey: 3.8, win: [0.62, 0.62], refl: 0.35 },
  tile: { bay: 3, storey: 3.2, win: [0.5, 0.55], refl: 0.15 },
  band: { bay: 6, storey: 3.2, win: [0.97, 0.5], refl: 0.45 },
};

/** The walls' colours by style (the frame round the windows), sRGB hex. */
const FRAMES: Record<Style, readonly number[]> = {
  // mullions and spandrels: bronze, charcoal, steel, silver, a black green, a warm white
  glass: [0x2e_2a_26, 0x2c_31_38, 0x4a_50_58, 0x9a_a0_a4, 0x1f_2a_26, 0xd8_d4_c8],
  // stone: limestone, buff, a warm grey, a pale stone, sandstone, a brown granite, a dark stone, a tan brick with stone trim
  grid: [0xcc_c1_aa, 0xba_a7_88, 0x9c_95_8a, 0xd6_d0_c2, 0xae_90_6a, 0x6f_5a_4a, 0x4b_46_40, 0xa8_8c_6c],
  // brick, the town's own: reds and a deep red, browns, tans and buffs, one painted pale, one grey
  tile: [
    0x8a_44_32, 0x76_38_2b, 0x92_4e_3a, 0x68_44_33, 0x58_3c_2f, 0x7c_56_40, 0xa8_8a_66, 0xb6_9a_76, 0xc2_ab_88,
    0x9a_7c_5c, 0xcb_c0_a8, 0x84_7c_70,
  ],
  // concrete: warm, cream, tan, grey, a brown, and bands of red brick
  band: [0xc6_bf_b0, 0xd2_ca_b8, 0xb0_a0_84, 0x94_90_88, 0x74_60_50, 0x8a_4a_36],
};
/** The glass's tints by style, sRGB hex. */
const TINTS: Record<Style, readonly number[]> = {
  // a curtain wall's glass is dark by day under the sky it mirrors: steel blues, greens, a bronze, a near black, a grey
  glass: [0x42_5c_72, 0x2f_62_56, 0x3a_70_60, 0x2c_44_60, 0x5c_4a_34, 0x22_2c_36, 0x58_64_6c],
  grid: [0x3a_44_50, 0x4a_50_58, 0x34_40_4a, 0x4a_40_34],
  tile: [0x2a_2e_33, 0x33_37_3b, 0x2e_2a_28],
  band: [0x41_56_6a, 0x3d_4a_50, 0x55_62_6e, 0x4a_44_38],
};

/** A random entry of a list. */
const pick = <T>(r: () => number, xs: readonly T[]): T => {
  const x = xs[Math.floor(r() * xs.length)];
  if (x === undefined) {
    throw new RangeError('pick: no entry to draw');
  }
  return x;
};

/** The style of a tower, drawn at random: a third are glass, the rest stone, brick and concrete. */
export function towerStyle(r: () => number): Style {
  const k = r();
  if (k < 0.34) {
    return 'glass';
  }
  if (k < 0.68) {
    return 'grid';
  }
  return k < 0.9 ? 'tile' : 'band';
}

/** A building under this height (m) is a walk-up or a loft: brick, four in five. */
const WALK_UP = 27;

/** The style of a building under the towers, `h` high (m), drawn at random: most are brick, some stone, few concrete, glass only on a higher one. */
export function lowStyle(r: () => number, h: number): Style {
  const k = r();
  if (h < WALK_UP) {
    if (k < 0.8) {
      return 'tile';
    }
    return k < 0.94 ? 'grid' : 'band';
  }
  if (k < 0.58) {
    return 'tile';
  }
  if (k < 0.82) {
    return 'grid';
  }
  return k < 0.93 ? 'band' : 'glass';
}

/** One of 256 levels of a colour's channel. */
const level = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/**
 * A palette colour as one building wears it: a little lighter or darker, a little warmer or cooler. No two walls weather alike, and a town
 * of six exact colours reads as a kit.
 */
function worn(hex: number, r: () => number): number {
  const k = 0.86 + r() * 0.24,
    warm = (r() - 0.5) * 0.08;
  const red = level(Math.floor(hex / 65_536) * k * (1 + warm)),
    green = level((Math.floor(hex / 256) % 256) * k),
    blue = level((hex % 256) * k * (1 - warm));
  return red * 65_536 + green * 256 + blue;
}

/** A building's walls and glass for its style (sRGB hex), drawn at random. */
export function colours(style: Style, r: () => number): { frame: number; tint: number } {
  return { frame: worn(pick(r, FRAMES[style]), r), tint: pick(r, TINTS[style]) };
}
