// Which tags the machines out of focus have, and where (docs/UI.md "Several machines"). One that is in the picture has its tag over its case. Tags never lie on each other
// or on what is `taken`: first they shrink to the name and the state, then those of one shelf join, then any that still touch. A machine out of the picture has none: the
// count at the edge of the screen stands for it. A rack and the laptop have tags of their own, which join nothing. Pure; all numbers are client pixels.
import * as place from '@/core/ui/place';
import { tagPlace } from './statusPlace';
import type * as places from './statusPlace';

/** `full`: name, state and warnings. `short`: name and state. `joined`: one for several machines. */
type Form = 'full' | 'short' | 'joined';

/** A machine by its number, or another thing of the room by its world id (`thingTags.ts`). */
export type TagId = number | string;

/** Where the case of a machine is on the screen (null: behind the eye), and the shelf it stands on. `small`: the short form is all it takes. */
export interface Tagged {
  id: TagId;
  shelf: string;
  at: place.Rect | null;
  small?: boolean;
}

export interface Tag extends places.Point {
  ids: readonly TagId[];
  form: Form;
}

export interface TagPlan {
  tags: Tag[];
  /** The machines and the things that no tag shows. */
  away: TagId[];
}

export interface TagRoom extends places.Room {
  sizes: Readonly<Record<Form, places.Size>>;
  /** What the tags keep clear of: the tag of the machine in focus, its warnings, the messages. */
  taken: readonly place.Rect[];
  /** The monitor's picture: the tags of the things keep clear of it too. */
  monitor?: place.Rect | null;
}

/** So much of a case, in each direction, is in the picture at least; of a rack, whose foot is often under the edge, and of the laptop less. */
const SEEN = 0.35,
  THING_SEEN = 0.15;

/** One tag on its way: its machines, its form and all that it stands for on the screen. */
interface Part {
  ids: TagId[];
  shelf: string;
  form: Form;
  over: place.Rect;
}

const share = (from: number, size: number, [lo, hi]: readonly [number, number]): number =>
  (Math.min(from + size, hi) - Math.max(from, lo)) / Math.max(1, size);

const isThing = (id: TagId | undefined): boolean => typeof id === 'string';

const isSeen = (id: TagId, r: place.Rect, { free }: places.Room): boolean => {
  const least = isThing(id) ? THING_SEEN : SEEN;
  return share(r.x, r.w, [free.x, free.x + free.w]) >= least && share(r.y, r.h, [free.y, free.y + free.h]) >= least;
};

const union = (a: place.Rect, b: place.Rect): place.Rect => {
  const x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

const boxOf = (p: Part, room: TagRoom): place.Rect => {
  const size = room.sizes[p.form],
    { x, y } = tagPlace(p.over, size, room) ?? p.over;
  return { x, y, ...size };
};

/** The parts whose tags touch another one, or something that is taken. */
function clashes(parts: readonly Part[], room: TagRoom): Set<Part> {
  const boxes = parts.map((p) => boxOf(p, room)),
    all = [...boxes, ...room.taken];
  return new Set(parts.filter((_, i) => all.some((b, k) => k !== i && place.overlaps(b, boxes[i] ?? b))));
}

const join = (a: Part, b: Part): Part => ({
  ids: [...a.ids, ...b.ids],
  shelf: a.shelf,
  form: 'joined',
  over: union(a.over, b.over),
});

/** One pair that `asks` for it becomes one; null: there is none. */
function joinOne(parts: readonly Part[], asks: (a: Part, b: Part) => boolean): Part[] | null {
  for (const [i, a] of parts.entries()) {
    const b = parts.slice(i + 1).find((x) => asks(a, x));
    if (b) {
      return parts.flatMap((p) => (p === b ? [] : [p === a ? join(a, b) : p]));
    }
  }
  return null;
}

/** Joins until no pair asks for it. */
function joinAll(parts: Part[], asks: (a: Part, b: Part) => boolean): Part[] {
  let now = parts;
  for (let next = joinOne(now, asks); next; next = joinOne(now, asks)) {
    now = next;
  }
  return now;
}

/** The places beside a thing that is taken, for a tag that would touch it: right, left, under, over. */
function besides(box: place.Rect, thing: place.Rect, gap: number): place.Rect[] {
  return [
    { ...box, x: thing.x + thing.w + gap },
    { ...box, x: thing.x - gap - box.w },
    { ...box, y: thing.y + thing.h + gap },
    { ...box, y: thing.y - gap - box.h },
  ];
}

const within = (b: place.Rect, { free }: places.Room): boolean =>
  b.x >= free.x && b.y >= free.y && b.x + b.w <= free.x + free.w && b.y + b.h <= free.y + free.h;

/** The nearest place to its own where the tag touches nothing; null: there is none near. */
function clear(box: place.Rect, others: readonly place.Rect[], room: TagRoom): place.Rect | null {
  const free = (b: place.Rect): boolean => within(b, room) && !others.some((o) => place.overlaps(o, b));
  if (free(box)) {
    return box;
  }
  const far = (b: place.Rect): number => Math.abs(b.x - box.x) + Math.abs(b.y - box.y),
    [near] = others
      .filter((o) => place.overlaps(o, box))
      .flatMap((o) => besides(box, o, room.gap / 2))
      .filter((b) => free(b) && far(b) <= box.w)
      .toSorted((a, b) => far(a) - far(b));
  return near ?? null;
}

/** The parts with as much on each tag as there is place for. */
function shrink(seen: Part[], room: TagRoom): Part[] {
  const tight = clashes(seen, room),
    shelves = new Set([...tight].map((p) => p.shelf)),
    // (the tags of one shelf look the same)
    short = seen.map((p): Part => (shelves.has(p.shelf) ? { ...p, form: 'short' } : p)),
    still = new Set([...clashes(short, { ...room, taken: [] })].map((p) => p.shelf)),
    shelf = joinAll(short, (a, b) => a.shelf === b.shelf && still.has(a.shelf));
  return joinAll(
    shelf,
    (a, b) => !isThing(a.ids[0]) && !isThing(b.ids[0]) && place.overlaps(boxOf(a, room), boxOf(b, room)),
  );
}

export function planTags(machines: readonly Tagged[], room: TagRoom): TagPlan {
  const seen = machines.flatMap(({ id, shelf, at, small }): Part[] =>
      at && isSeen(id, at, room) ? [{ ids: [id], shelf, form: small === true ? 'short' : 'full', over: at }] : [],
    ),
    tags: Tag[] = [],
    done: place.Rect[] = [...room.taken];
  for (const p of shrink(seen, room)) {
    const at = clear(boxOf(p, room), isThing(p.ids[0]) && room.monitor ? [...done, room.monitor] : done, room);
    if (at) {
      done.push(at);
      tags.push({ ids: p.ids, form: p.form, x: at.x, y: at.y });
    }
  }
  const shown = new Set(tags.flatMap((t) => t.ids));
  return { tags, away: machines.flatMap(({ id }) => (shown.has(id) ? [] : [id])) };
}

/** Do two plans draw the same tags (their places may differ)? */
export const planKey = ({ tags, away }: TagPlan): string =>
  `${tags.map((t) => `${t.form}:${t.ids.join(',')}`).join(' ')}|${away.join(',')}`;
