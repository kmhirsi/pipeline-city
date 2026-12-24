// The city outside the room's window (drawn by `view.ts`), in metres: x east, y up from the street, z south. The room is a flat on a
// high floor, its floor `FLOOR_UP` m up, in a building that stands turned from the grid (`planview.ts`): the room's camera, moved here
// (`toOutside`), looks north-east over the roofs of the near blocks, across the grid at a slant, to the downtown towers. A grid of streets and
// avenues, blocks of buildings on lots, taller toward the downtown cores. Pure: the sizes and the places.
import { crownOf } from './plancrown';
import type * as crownTypes from './plancrown';
import { GRID, PARKS, blockRect, downtown, rng } from './plangrid';
import type * as gridTypes from './plangrid';
import { STYLES, colours, lowStyle, towerStyle } from './planlook';
import type * as lookTypes from './planlook';
import { atFloor, massOf } from './planmass';
import type * as massTypes from './planmass';
import { FLOOR_UP, inCity } from './planview';

export type { Tier } from './planmass';
export { STYLES } from './planlook';
export { CURB, GRID, PARKS, avenueX, blockRect, downtown, rng, streetZ } from './plangrid';
export { FLOOR_UP, M, VIEW_TURN, behindUs, inCity, toFacade, toOutside } from './planview';
export type { Rect } from './plangrid';
export { CAR_COLOURS, DETAIL, LANES, heading, lamps, onCrossing, parked, trees } from './planstreet';
export type { Car, Lamp, Tree, TreeKind } from './planstreet';

export interface Building {
  /** Its stages, one on the other (`planmass.ts`). */
  tiers: massTypes.Tier[];
  style: lookTypes.Style;
  /** The walls' colour (the frame round the windows) and the glass's tint, sRGB hex. */
  frame: number;
  tint: number;
  /** Its top (`plancrown.ts`): flat under its plant, stepped, roofed, cut at a slant, a rare mast; a landmark's is set by hand. */
  crown: crownTypes.Crown;
  seed: number;
  /** A landmark's own light, sRGB hex: at night its head, its edges and its crown are lit in it, so the skyline reads after dark. */
  light?: number;
}

/** A building's highest tier. */
export const topTier = (b: Building): massTypes.Tier => {
  const t = b.tiers.at(-1);
  if (!t) {
    throw new Error('a building has no tier');
  }
  return t;
};

/** The height of a building's top. */
export const topOf = (b: Building): number => topTier(b).y1;

/** The tall landmarks, set by hand in the middles of their blocks (i, j): the footprint's half sizes, the height, the crown, the light. */
const LANDMARKS = [
  { i: 11, j: 29, hx: 26, hz: 26, h: 410, crown: 'spire', light: 0xff_e0_b4 },
  { i: 14, j: 23, hx: 30, hz: 22, h: 300, crown: 'lantern', light: 0xff_b0_62 },
  { i: 10, j: 33, hx: 24, hz: 26, h: 360, crown: 'mast', light: 0x6f_dc_ff },
  { i: 19, j: 18, hx: 28, hz: 26, h: 290, crown: 'mast', light: 0xff_7a_52 },
  { i: 6, j: 9, hx: 20, hz: 20, h: 150, crown: 'lantern' },
] as const;

/**
 * Where a lot is: how downtown it is, how far from the window (m), how far up the town's rise it stands (0 by the window, 1 from `RISE_END`
 * on), and its shorter side (m).
 */
interface Site {
  d: number;
  dist: number;
  rise: number;
  w: number;
}

/** The town by the window is low, walk-ups and lofts, to `RISE_0` (m); from there it rises to `RISE_END`, where the taller blocks are many. */
const RISE_0 = 220,
  RISE_END = 1300;

function siteOf(lot: gridTypes.Rect): Site {
  const cx = (lot.x0 + lot.x1) / 2,
    cz = (lot.z0 + lot.z1) / 2,
    dist = Math.hypot(cx - GRID.av0, cz),
    t = Math.min(1, Math.max(0, (dist - RISE_0) / (RISE_END - RISE_0)));
  return { d: downtown(cx, cz), dist, rise: t * t * (3 - 2 * t), w: Math.min(lot.x1 - lot.x0, lot.z1 - lot.z0) };
}

/** A lot this wide (m) or wider can carry a tower. */
const TOWER_LOT = 24;

/**
 * The height drawn for a building that is not set by hand (m), before it is rounded to storeys. A town of the grid: most of it walk-ups
 * and lofts of four to seven storeys, wall to wall; among them blocks of ten to twenty storeys, more of them further out, on the avenues'
 * corners (`corner`) and downtown; then the towers. A narrow lot stays low: a building is not much higher than about twice its width.
 */
function freeHeight(
  { d, dist, rise, w }: Site,
  r: () => number,
  { tower, corner }: { tower: boolean; corner: boolean },
): number {
  let h = 0;
  if (tower) {
    h = 60 + r() * 70 * rise + d * (60 + r() * 170);
  } else {
    const block = r() < 0.08 + 0.3 * rise + 0.5 * d + (corner ? 0.2 : 0);
    h = Math.min(block ? 30 + r() * (22 + 30 * rise) + d * 34 : 13 + r() * 10 + d * 20, 8 + 2.4 * w);
  }
  // out of the cores a building stays under a line that rises from under the window, so the near town steps up toward the skyline and does not hide it
  return d < 0.3 ? Math.min(h, 0.45 * FLOOR_UP + 0.11 * dist) : h;
}

/** What a landmark sets by hand. */
interface Forced {
  h: number;
  crown: crownTypes.Crown;
  light?: number | undefined;
}

/** One building on a lot, its height drawn from where the lot is. `corner`: the lot is at its block's end, on an avenue. */
function building(
  lot: gridTypes.Rect,
  r: () => number,
  { forced, corner = false }: { forced?: Forced; corner?: boolean } = {},
): Building {
  const site = siteOf(lot),
    tower = forced !== undefined || (site.w > TOWER_LOT && r() < 0.07 * site.rise + 0.6 * site.d),
    drawn = forced?.h ?? freeHeight(site, r, { tower, corner }),
    style = tower ? towerStyle(r) : lowStyle(r, drawn),
    { storey } = STYLES[style],
    h = Math.max(storey * 3, atFloor(drawn, storey)),
    tiers = massOf(lot, r, { h, storey, style, tower }),
    look = colours(style, r),
    seed = Math.floor(r() * 1e6);
  return {
    tiers,
    style,
    ...look,
    crown: forced?.crown ?? crownOf({ tiers, style, seed }),
    seed,
    ...(forced?.light === undefined ? {} : { light: forced.light }),
  };
}

const isPark = (i: number, j: number): boolean => PARKS.some(([a, b]) => a === i && b === j);

/** Every building of the city, block by block: each block cut into lots across and along, some lots joined for a tower. */
export function buildings(): Building[] {
  const r = rng(13),
    out: Building[] = [];
  for (let j = GRID.row0; j < GRID.rows; j++) {
    for (let i = GRID.col0; i < GRID.col1; i++) {
      // (far out the city ends at the edge of the view: `inCity`)
      if (isPark(i, j) || !inCity(i, j)) {
        continue;
      }
      const b = blockRect(i, j),
        mid: [number, number] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      const mark = LANDMARKS.find((l) => l.i === i && l.j === j);
      if (mark) {
        const [x, z] = mid;
        out.push(
          building({ x0: x - mark.hx, x1: x + mark.hx, z0: z - mark.hz, z1: z + mark.hz }, r, {
            forced: { h: mark.h, crown: mark.crown, ...('light' in mark ? { light: mark.light } : {}) },
          }),
        );
        // its plaza round it, low wings at the block's ends
        for (const [x0, x1] of [
          [b.x0, b.x0 + 18],
          [b.x1 - 18, b.x1],
        ] as const) {
          out.push(building({ x0, x1, z0: b.z0, z1: b.z1 }, r, { forced: { h: 14 + r() * 10, crown: 'none' } }));
        }
        continue;
      }
      out.push(...lots(b, r));
    }
  }
  return out;
}

/** A block this near the window (m) is cut in the narrow lots of walk-ups: the eye reads each front. */
const FINE_LOTS = 700;

/**
 * A row of lots wall to wall along a strip, each its own building: `fine` 9 to 23 m wide, else 14 to 36 m. `ends`: whether the strip's
 * first and last lots are on an avenue.
 */
function row(
  strip: gridTypes.Rect,
  r: () => number,
  { fine, ends }: { fine: boolean; ends: readonly [boolean, boolean] },
): Building[] {
  const out: Building[] = [];
  for (let x = strip.x0; x < strip.x1 - 1;) {
    let w = fine ? 9 + r() * 14 : 14 + r() * 22;
    if (strip.x1 - (x + w) < 9) {
      w = strip.x1 - x;
    }
    const corner = (ends[0] && x === strip.x0) || (ends[1] && x + w >= strip.x1 - 0.01);
    out.push(building({ x0: x, x1: x + w, z0: strip.z0, z1: strip.z1 }, r, { corner }));
    x += w;
  }
  return out;
}

/**
 * A plain block's buildings. The block is cut along its length in parts. Most parts are two rows of lots back to back, a dozen fronts wall
 * to wall, each its own height and colour; some are one large lot through the block from street to street, for a loft, an apartment block
 * or a tower: more of them further out and downtown.
 */
function lots(b: gridTypes.Rect, r: () => number): Building[] {
  const out: Building[] = [],
    [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2],
    d = downtown(mx, mz),
    fine = Math.hypot(mx - GRID.av0, mz) < FINE_LOTS,
    back = (b.z0 + b.z1) / 2;
  for (let x = b.x0; x < b.x1 - 1;) {
    const through = r() < (fine ? 0.1 : 0.22) + 0.5 * d;
    let w = through ? 26 + r() * 34 + d * 20 : 34 + r() * 40;
    if (b.x1 - (x + w) < 16) {
      w = b.x1 - x;
    }
    const ends = [x === b.x0, x + w >= b.x1 - 0.01] as const,
      part = { x0: x, x1: x + w };
    if (through) {
      out.push(building({ ...part, z0: b.z0, z1: b.z1 }, r, { corner: ends[0] || ends[1] }));
    } else {
      out.push(
        ...row({ ...part, z0: b.z0, z1: back }, r, { fine, ends }),
        ...row({ ...part, z0: back, z1: b.z1 }, r, { fine, ends }),
      );
    }
    x += w;
  }
  return out;
}
