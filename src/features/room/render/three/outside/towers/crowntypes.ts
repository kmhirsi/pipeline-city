// The types a tower's tops share (`crown.ts` and each top's module): the top being built, and its tips.
import type { Mass } from './mass';
import type { Building, Rect, Top, V3 } from './types';

/** A top being built: the building's mass, the building, its top tier, and what the top's pieces read. */
export interface Crowning {
  m: Mass;
  b: Building;
  top: Top;
  /** The top tier's shorter and longer sides (m). */
  short: number;
  long: number;
  /** How much larger a taller tower's top is (1 at 110 m). */
  k: number;
  /** The top's own stream: its sizes and its choices (the building's stream gives only the beacons' phases). */
  own: () => number;
  /** How far the building is from the window (m): `fine`, near enough for a top's second pieces; `close`, for its smallest. */
  away: number;
  fine: boolean;
  close: boolean;
  /** A far block at Low: its top is its silhouette only. */
  low: boolean;
  /** The crown's own light at night (sRGB hex), or none. */
  glow: number | undefined;
  /** Where a piece flush with the walls starts: over the parapet (on a far Low block, which has none, on the roof). */
  foot: number;
}

/** A top's tips, the highest first: where its red beacons stand. `open`: the roof's corners are free for theirs. */
export interface Tips {
  at: V3[];
  open: boolean;
}

/** A pair of heights: from, to. */
export type Ys = readonly [number, number];
/** A rect and the heights a piece on it runs between. */
export type Span = readonly [r: Rect, y0: number, y1: number];
