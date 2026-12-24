// The city's ground (`plan.ts`): the random source, the grid of streets and avenues, the downtown cores and the parks. Pure.

/** A small seeded random source (mulberry32): the same city every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The pavements stand this high over the road (m). */
export const CURB = 0.15;

/**
 * The grid. Streets run along x, one every `pz` metres away from us, the first one under our window (our facade is its north side at z = 0);
 * avenues run along z, away from us, one every `px` metres, one of them (x = `av0`) down the middle of the view. `street` and `avenue` are
 * the full widths between the facades, `walk` each pavement's width. Our building stands turned from the grid (`VIEW_TURN`, `plan.ts`), so
 * the window looks north-east: the streets run from `row0` (behind our street's line, to the east of us) to `rows`, the avenues from `col0`
 * to `col1`.
 */
export const GRID: Readonly<
  Record<'pz' | 'street' | 'px' | 'avenue' | 'av0' | 'walk' | 'row0' | 'rows' | 'col0' | 'col1', number>
> = {
  pz: 84,
  street: 24,
  px: 150,
  avenue: 32,
  av0: -36,
  walk: 5,
  row0: -9,
  rows: 52,
  col0: -6,
  col1: 30,
};

/** The middle line (z) of street `j` (0: ours) and the middle line (x) of avenue `i` (0: the one the window looks down). */
export const streetZ = (j: number): number => -GRID.street / 2 - j * GRID.pz;
export const avenueX = (i: number): number => GRID.av0 + i * GRID.px;

/** A rectangle on the ground (x0 < x1, z0 < z1). */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** The block between streets j and j + 1 and avenues i and i + 1, to its facades' lines. */
export function blockRect(i: number, j: number): Rect {
  return {
    x0: avenueX(i) + GRID.avenue / 2,
    x1: avenueX(i + 1) - GRID.avenue / 2,
    z0: streetZ(j + 1) + GRID.street / 2,
    z1: streetZ(j) - GRID.street / 2,
  };
}

/**
 * Where the towers crowd: their middle and spread (m). The downtown's main core is 3 km out, a little left of the middle of the window's
 * view; a second one is to its right; a small cluster of towers stands in the middle distance, so the eye has a step between the near roofs
 * and the skyline.
 */
const CORES = [
  { x: 1720, z: -2460, r: 650, k: 1 },
  { x: 2890, z: -1600, r: 500, k: 0.75 },
  { x: 960, z: -800, r: 250, k: 0.5 },
] as const;

/** How downtown a point is (0 out in the city, 1 in the core's middle). */
export function downtown(x: number, z: number): number {
  let v = 0;
  for (const c of CORES) {
    v = Math.max(v, c.k * Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r)));
  }
  return v;
}

/** The blocks that are a park (trees on a lawn), by their (i, j). */
export const PARKS = [
  [0, 2],
  [2, 4],
  [5, 3],
] as const;
