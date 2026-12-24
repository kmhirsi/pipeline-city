// The top a building wears (`plan.ts` asks for it, `towers/crown.ts` builds it): picked by the building's walls, its height and its top
// tier's size, from the building's own seed. The plan's stream is not drawn from: a change in the plan moves no top, and a change here moves
// no building. The low town's roofs are flat: a block ends under its plant, a brick one under its water tank; a high stone one steps back to
// its head. The skyline's glass towers are modern: a slant, a notch, an open frame, a lit crown of glass or a mast on many. Pure.
import { rng } from './plangrid';
import type * as gridTypes from './plangrid';
import type { Style } from './planlook';

/**
 * A building's top. Flat: `none` (a low roof and its plant), `flat` (the lift's overrun, cooling towers, a window-washing rig), `penthouse`
 * (a plant block set back), `blocks` (two of two heights), `screen` (the walls carried up round the plant), `cap` (a last stage set back),
 * `tank` (a water tank on its legs by the stair's bulkhead). Shaped: `stepped` (stages that shrink), `slant` (cut by one sloping plane), `fins` (two
 * slabs of glass, each cut at a slant, a gap between them), `notch` (one part carried higher), `tiara` (an open frame of fins). Rare:
 * `mast`, `twin` (two masts), `lantern` (a lit crown of glass), and a landmark's `spire` of glass. No roofed head (a hipped roof, a dome):
 * the skyline is a modern one.
 */
export type Crown =
  | 'none'
  | 'flat'
  | 'penthouse'
  | 'blocks'
  | 'screen'
  | 'cap'
  | 'tank'
  | 'stepped'
  | 'slant'
  | 'fins'
  | 'notch'
  | 'tiara'
  | 'mast'
  | 'twin'
  | 'lantern'
  | 'spire';

/** What the pick reads of a building: its tiers (the last is its top), its walls, its seed. */
interface Topped {
  tiers: readonly (gridTypes.Rect & { y1: number })[];
  style: Style;
  seed: number;
}

/** The tops a style's towers wear, each with its weight among them. */
type Odds = readonly (readonly [Crown, number])[];
const ODDS: Record<Style, Odds> = {
  // a curtain wall ends behind its screen, in a notch or under a slant as often as flat in its plant (by day a row of plain flat roofs was
  // no skyline); two fins or an open frame is one tower in many; the masts are its own
  glass: [
    ['flat', 8],
    ['penthouse', 9],
    ['screen', 16],
    ['blocks', 7],
    ['notch', 16],
    ['cap', 3],
    ['slant', 16],
    ['fins', 9],
    ['tiara', 9],
    ['lantern', 6],
    ['mast', 8],
    ['twin', 4],
  ],
  // a stone office ends in its plant, a last stage or its tank, or behind a new screen of metal; a high one steps back to its head or wears
  // a new head of glass. No hipped roof: the owner's skyline is a modern one (2026-12-24)
  grid: [
    ['penthouse', 14],
    ['cap', 12],
    ['flat', 12],
    ['tank', 12],
    ['stepped', 10],
    ['blocks', 8],
    ['screen', 8],
    ['notch', 9],
    ['slant', 7],
    ['lantern', 4],
    ['mast', 5],
  ],
  // a brick tower keeps its water tank
  tile: [
    ['tank', 36],
    ['penthouse', 20],
    ['flat', 18],
    ['cap', 14],
    ['blocks', 6],
    ['stepped', 5],
  ],
  // a concrete slab ends in its plant
  band: [
    ['penthouse', 26],
    ['flat', 24],
    ['blocks', 18],
    ['screen', 14],
    ['cap', 10],
    ['tank', 8],
    ['notch', 8],
    ['slant', 5],
  ],
};

/** What a top needs of its building: its height over or under a line (m), its top tier's least width (m), its most length for its width. */
interface Needs {
  over?: number;
  under?: number;
  wide?: number;
  square?: number;
}
const NEEDS: Partial<Record<Crown, Needs>> = {
  mast: { over: 150, wide: 8 },
  twin: { over: 150, wide: 16 },
  lantern: { over: 110, wide: 14 },
  tank: { under: 125, wide: 9 },
  penthouse: { wide: 10 },
  cap: { wide: 10 },
  blocks: { wide: 14 },
  screen: { wide: 10 },
  // (a shaped head is a tall tower's: on a block of twenty storeys it is a toy. A slant and an open frame are a mid tower's too: by day
  // the towers of 75 to 110 m were all plain flat roofs)
  stepped: { over: 95, wide: 14 },
  slant: { over: 75, wide: 12 },
  fins: { over: 95, wide: 14, square: 2.2 },
  notch: { wide: 13 },
  tiara: { over: 85, wide: 14 },
};
/** A tower over `TALL` (m) is the skyline's: the plain flat roof is this much less likely on it. */
const TALL = 110,
  TALL_FLAT = 0.5;

/** A top tier as a top's needs read it: its height, and its shorter and longer sides (m). */
interface Head {
  h: number;
  short: number;
  long: number;
}

/** Whether a top with these needs fits a top tier. */
function fits({ over = 0, under = Infinity, wide = 0, square = Infinity }: Needs, { h, short, long }: Head): boolean {
  return h > over && h < under && short >= wide && long <= short * square;
}

/** A building this high or lower has no top of its own (m): its roof and its plant are its top. */
const TOWER = 60;

/** The top of a building, from its own seed. */
export function crownOf({ tiers, style, seed }: Topped): Crown {
  const t = tiers.at(-1);
  if (!t) {
    return 'none';
  }
  const r = rng(seed ^ 0xc2_07),
    head: Head = { h: t.y1, short: Math.min(t.x1 - t.x0, t.z1 - t.z0), long: Math.max(t.x1 - t.x0, t.z1 - t.z0) };
  if (head.h <= TOWER) {
    // under the towers, a building of stone or brick of six storeys or more often keeps its water tank: the town's own mark
    return (style === 'tile' || style === 'grid') && head.h > 19 && head.short > 9 && r() < 0.3 ? 'tank' : 'none';
  }
  const odds = ODDS[style]
    .filter(([c]) => fits(NEEDS[c] ?? {}, head))
    .map(([c, k]) => [c, c === 'flat' && head.h > TALL ? k * TALL_FLAT : k] as const);
  let total = 0;
  for (const [, k] of odds) {
    total += k;
  }
  let at = r() * total;
  for (const [c, k] of odds) {
    at -= k;
    if (at < 0) {
      return c;
    }
  }
  return 'flat';
}
