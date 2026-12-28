// The small switch: 8 network ports on the post of a shelf for PCs (docs/ROOM_PLACES.md "The network"). The shop puts it up where PCs wait for a jack. A shelf has one
// at the most. It goes with its shelf, and then hangs on the next shelf that has none. What it does for the cables is in features/network/sim/cabling.ts.

import type { Business } from '../business';
import { isNat, isObj } from '../saveGuards';
import { SHELVES, shelfOf } from './places';
import type * as places from './places';
import type { Site } from './site';

export class SmallSwitches {
  /** The shelves that have one. */
  readonly at = new Set<places.ShelfId>();
  /** The ones that wait for a shelf. */
  spare = 0;
}

/** Its number among all switches of the room. The gear of the racks counts from 1 up. */
export const smallId = (shelf: places.ShelfId): number => -1 - SHELVES.indexOf(shelf);

/** The shelves that stand: each has a PC on it. */
const standing = ({ machines }: Business): places.ShelfId[] => {
  const used = new Set(machines.map((g) => (g.kind === 'pc' ? shelfOf(g.place) : null)));
  return SHELVES.filter((id) => used.has(id));
};

/** The shelves that can take one, the one with the most PCs first. */
export function bareShelves(biz: Business): places.ShelfId[] {
  const pcs = (id: places.ShelfId): number =>
    biz.machines.filter((g) => g.kind === 'pc' && shelfOf(g.place) === id).length;
  return standing(biz)
    .filter((id) => !biz.site.small.at.has(id))
    .toSorted((a, b) => pcs(b) - pcs(a));
}

/** The switches follow the shelves: call it after a PC has moved, and when one was bought. */
export function hangSmall(biz: Business): void {
  const { small } = biz.site,
    here = new Set(standing(biz));
  for (const id of small.at) {
    if (!here.has(id)) {
      small.at.delete(id);
      small.spare++;
    }
  }
  for (const id of small.spare > 0 ? bareShelves(biz).slice(0, small.spare) : []) {
    small.at.add(id);
    small.spare--;
  }
}

/** In the save: the shelves that have one, and how many wait. Nothing before the first one. */
export interface SavedSmall {
  at: places.ShelfId[];
  spare?: number;
}

export const savedSmall = ({ small: { at, spare } }: Site): { small?: SavedSmall } =>
  at.size + spare > 0 ? { small: { at: [...at], ...(spare > 0 ? { spare } : {}) } } : {};

export function restoreSmall({ small }: Site, saved: SavedSmall | undefined): void {
  for (const id of saved?.at ?? []) {
    small.at.add(id);
  }
  small.spare = saved?.spare ?? 0;
}

const isShelf = (x: unknown): boolean => SHELVES.some((id) => id === x);

/** Two on one shelf are one too many. That its shelf stands is not asked: with no PC there it carries nothing, and the next move takes it along. */
export function checkSmall(small: unknown): void {
  if (small === undefined) {
    return;
  }
  const { at, spare = 0 } = isObj(small) ? small : {};
  if (!Array.isArray(at) || !at.every((x) => isShelf(x)) || new Set(at).size !== at.length || !isNat(spare)) {
    throw new Error('save: "site.small" must be {at, spare}, each shelf once');
  }
}
