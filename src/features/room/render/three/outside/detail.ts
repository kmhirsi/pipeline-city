/**
 * How much of the city is built: 'high' is the full city, 'low' the cut one for the Low tier (docs: low-city-draws design). 'medium' is
 * High's city with High's shader, its far buildings plain blocks (`MEDIUM_WHOLE`), in a picture of fewer pixels (`MEDIUM_SUPER`).
 */
export type CityDetail = 'high' | 'medium' | 'low';

/** At Medium, a building within this distance of the window (m, a ring's edge: where High's roof clutter ends) is whole; past it, a plain block. */
export const MEDIUM_WHOLE = 900;
/** At Medium, the picture's pixels per frame pixel each way at most (High: `SUPER`, `quad.ts`). */
export const MEDIUM_SUPER = 1.25;
/**
 * At Medium a wall's windows go to their mean at this share of High's pixel width (`towers/facade.ts`): Medium's picture pixel is about twice
 * High's, so unscaled a tower some hundred metres off would be a flat block where High shows its rows of windows.
 */
export const MEDIUM_FW = 0.6;
/**
 * At Medium the clouds' map is drawn in this many strips, one a draw of the picture (High: 32, `cloudmap.ts`). A strip of High's was 8.5 ms
 * of a 75 ms draw on an integrated GPU; the map is the same, it is full four times later (the reader turns the last one with the wind).
 */
export const MEDIUM_CLOUD_STRIPS = 128;

/** At Low, the rings (`RINGS` in `towers/rings.ts`) from the window that stay real buildings; the rest are one mesh of plain blocks. */
export const LOW_NEAR_RINGS = 2;
/** At Low, `sweptMerge` cuts the streets by cells of the ground this size (m). */
export const LOW_CELL = 96;
/** At Low, the picture is drawn each this many ticks (High: 3). */
export const LOW_EVERY = 6;
/** At Low, the share of the cars that drive. */
export const LOW_FLEET = 0.5;
/** At Low, street furniture (small things: drains, tree pits) is built only within this distance of the window (m). */
export const LOW_FURNITURE_M = 150;

/** The Low cuts, each by name: `?citycuts=` picks which apply (isolation, to find what a cut costs). */
export const CITY_CUTS = [
  'cadence',
  'far',
  'streets',
  'furniture',
  'trees',
  'steam',
  'fleet',
  'palette',
  'facade',
  'sky',
  'clock',
] as const;
type CityCut = (typeof CITY_CUTS)[number];
export type CityCuts = Readonly<Record<CityCut, boolean>>;

const cuts = (on: boolean | ReadonlySet<string>): CityCuts => {
  const has = (c: CityCut): boolean => on === true || (on !== false && on.has(c));
  return {
    cadence: has('cadence'),
    far: has('far'),
    streets: has('streets'),
    furniture: has('furniture'),
    trees: has('trees'),
    steam: has('steam'),
    fleet: has('fleet'),
    palette: has('palette'),
    facade: has('facade'),
    sky: has('sky'),
    clock: has('clock'),
  };
};

/**
 * Which cuts apply. High: none, whatever the query says. Low with no `citycuts`: all, on every browser (Firefox had none until CITY-05:
 * its Low idle ran slower with the cuts at 7a64e36; it no longer does, `docs/render/lod.md` "The city at Low"). Low with `citycuts=a,b`:
 * only those named (`none`, an empty list or unknown names: no cut).
 */
export function parseCityCuts(search: string, detail: CityDetail): CityCuts {
  if (detail !== 'low') {
    return cuts(false);
  }
  const q = new URLSearchParams(search).get('citycuts');
  if (q === null) {
    return cuts(true);
  }
  return cuts(new Set(q.split(',').map((s) => s.trim().toLowerCase())));
}

/** The buildings' detail (`towers/rings.ts`) of a view: the view's own, but High's for a Low view without its `far` cut. */
export function massDetail(detail: CityDetail, { far }: CityCuts): CityDetail {
  if (detail === 'medium') {
    return detail;
  }
  return far ? 'low' : 'high';
}

/** The cuts of this page's query (`parseCityCuts` of `location.search`). */
export const cityCuts = (detail: CityDetail): CityCuts =>
  parseCityCuts(typeof location === 'undefined' ? '' : location.search, detail);
