// Lays out one level of the Performance overlay: the chips on their parts, the tags round them, and a line for a tag that is not at its part. Pure.
import type { Rect } from '@/core/ui/place';
import { placeChips } from './chipPlace';
import * as leader from './leader';
import type { PerfItem } from './perfItems';
import { clip } from './perfLevel';
import * as spots from './perfPlace';
import { resting } from './perfRest';

export interface Pill {
  it: PerfItem;
  w: number;
  h: number;
  part: Rect;
  was: string | undefined;
}

export interface Laid {
  spot: spots.Spot | null;
  line: leader.Line | null;
}

type Spots = Map<string, spots.Spot>;

const rectsOf = (boxes: readonly spots.Box[], at: Spots): Rect[] =>
  boxes.flatMap(({ id, w, h }) => {
    const s = at.get(id);
    return s ? [{ x: s.x, y: s.y, w, h }] : [];
  });

/** The chips choose first, on their parts. Where that leaves a tag no room at its part, the tags choose first and the chips step aside. */
function placeBoth(tags: readonly spots.Box[], chips: readonly spots.Box[], field: spots.Field): Spots {
  const around = (rects: Rect[]): spots.Field => ({ ...field, blocked: [...field.blocked, ...rects] });
  const on = placeChips(chips, field),
    beside = spots.placeAll(tags, around(rectsOf(chips, on)));
  if (tags.every(({ id }) => beside.get(id)?.slot.endsWith('-far') === false)) {
    return new Map([...on, ...beside]);
  }
  const first = spots.placeAll(tags, field),
    left = around(rectsOf(tags, first));
  return new Map([...first, ...placeChips(chips, left)]);
}

/** Where each pill stands, by the item's id. */
export function layPills(pills: readonly Pill[], field: spots.Field): Map<string, Laid> {
  // (a part may reach out of the case, as a network card with its cable: its boxes go by what is inside)
  const inCase = (part: Rect): Rect => (field.home ? clip(part, field.home) : null) ?? part;
  const boxes = pills.map(({ it, w, h, part, was }) => ({
    id: it.id,
    chip: resting(it),
    w,
    h,
    part: inCase(part),
    was,
  }));
  const at = placeBoth(
    boxes.filter((b) => !b.chip),
    boxes.filter((b) => b.chip),
    field,
  );
  return new Map(
    boxes.map(({ id, chip, part, w, h }) => {
      const spot = at.get(id) ?? null;
      const line = spot && !chip ? leader.leaderOf({ x: spot.x, y: spot.y, w, h }, part, field) : null;
      return [id, { spot, line }];
    }),
  );
}
