// Which ring round the window each building of the city is in, and where it stands from the window (`rings.ts` builds them).
import { LOW_NEAR_RINGS, MEDIUM_WHOLE } from '../detail';
import { GRID, behindUs } from '../plan';
import { bearing } from '../sweep';
import { footOf } from './basics';
import { CLUTTER } from './roof';
import type { Building, CityDetail } from './types';

/** The rings round the window (m: each one's outer edge) whose buildings make one geometry each: a draw, cut to what the camera sees (`sweep.ts`). */
const RINGS = [150, 300, 600, CLUTTER, 1800, 3600, Infinity] as const;

/** How far a building is from the window (m): its foot's middle from the avenue's, and out. */
export function awayOf(b: Building): number {
  const t = footOf(b);
  return Math.hypot((t.x0 + t.x1) / 2 - GRID.av0, t.z1);
}

/** At Low, a building within this distance of the window (m, a ring's edge) is whole, as High's; past it, a plain block (`block`). */
export const LOW_WHOLE = 600;

/** At a detail, a building within this distance of the window (m) is whole; past it, a plain block. High: every building is whole. */
const WHOLE = { high: Infinity, medium: MEDIUM_WHOLE, low: LOW_WHOLE } as const;

/**
 * Whether a building is a plain block at a detail. One behind our facade's plane is plain at every detail: no eye sees it, only its shadow
 * falls into the view.
 */
export const isPlain = (b: Building, detail: CityDetail): boolean => awayOf(b) >= WHOLE[detail] || behindUs(footOf(b));

/** A building's bearing from the window: its foot's middle's. */
export function midOf(b: Building): number {
  const t = footOf(b);
  return bearing((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2);
}

/** A ring to build: its buildings, and its inner edge (m from the window). */
interface Ring {
  bs: Building[];
  from: number;
}

/** The buildings in their rings, nearest first. At Low the rings past the near ones are one (the last). */
export function ringsOf(bs: readonly Building[], low: boolean): Ring[] {
  const rings: Ring[] = RINGS.map((_, k) => ({ bs: [], from: RINGS[k - 1] ?? 0 }));
  for (const b of bs) {
    const ring = rings[RINGS.findIndex((r) => awayOf(b) < r)];
    if (ring === undefined) {
      throw new Error('a building past every ring');
    }
    ring.bs.push(b);
  }
  // At Low the rings past the near ones merge into one mesh. A building within `LOW_WHOLE` is whole (its parapet, its roof's plant and its
  // signs are High's: the window looks down on them); past it, a plain block
  const far = { bs: rings.slice(LOW_NEAR_RINGS).flatMap((r) => r.bs), from: RINGS[LOW_NEAR_RINGS - 1] ?? 0 };
  return (low ? [...rings.slice(0, LOW_NEAR_RINGS), far] : rings).filter((r) => r.bs.length > 0);
}
