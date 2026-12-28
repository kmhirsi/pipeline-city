// Where the parts of the Status overlay stand on screen: the tag, the warnings, the pill at the heap and the list of the keys. Pure.
// All numbers are client pixels measured from the page and the renderer, not design sizes.
import * as place from '@/core/ui/place';

export interface Size {
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(lo, hi), Math.max(lo, v));

/** What the placement needs to know: the area no panel covers, and the gap between two things. */
export interface Room {
  free: place.Rect;
  gap: number;
}

/** The corner nearest to `p` where the whole box is in the free area. */
const inside = (p: Point, size: Size, { free }: Room): Point => ({
  x: clamp(p.x, free.x, free.x + free.w - size.w),
  y: clamp(p.y, free.y, free.y + free.h - size.h),
});

/** The tag: over the middle of the case, never out of the free area. Null: the case is out of view. */
export function tagPlace(pc: place.Rect, size: Size, room: Room): Point | null {
  return place.overlaps(pc, room.free)
    ? inside({ x: pc.x + pc.w / 2 - size.w / 2, y: pc.y - room.gap - size.h }, size, room)
    : null;
}

/** The plate of machine number `index` out of view: in rows right of the tag, or left of it, or in a column over it (under it at the top of the area). */
export function otherPlace(tag: place.Rect, size: Size, room: Room & { index: number }): Point {
  const { free, gap, index } = room,
    y = tag.y + tag.h - size.h,
    step = size.w + gap,
    line = size.h + gap / 2,
    // (how many plates a row has at each side)
    right = Math.floor((free.x + free.w - tag.x - tag.w) / step),
    left = Math.floor((tag.x - free.x) / step),
    up = tag.y - (index + 1) * line,
    middle = tag.x + tag.w / 2 - size.w / 2;
  if (right > 0) {
    return { x: tag.x + tag.w + gap + (index % right) * step, y: y + Math.floor(index / right) * line };
  }
  if (left > 0) {
    return { x: tag.x - ((index % left) + 1) * step, y: y + Math.floor(index / left) * line };
  }
  return inside({ x: middle, y: up >= free.y ? up : tag.y + tag.h + gap / 2 + index * line }, size, room);
}

/** What a box must leave clear when it stands beside the PC. Null: not in view. */
export interface Clear {
  tag: place.Rect | null;
  monitor: place.Rect | null;
}

const covers = (p: Point, size: Size, thing: place.Rect | null): boolean =>
  thing !== null && place.overlaps({ ...p, ...size }, thing);

/**
 * The warnings: left of the case under the tag's height, or right of it when the left has no room. Where the left spot would cover the
 * monitor's picture: above the tag, and with no room there over the case. Null: no place.
 */
export function warningsPlace(pc: place.Rect, size: Size, room: Room & Clear): Point | null {
  const { free, gap, tag, monitor } = room,
    y = clamp(pc.y + gap, free.y, free.y + free.h - size.h),
    left = { x: pc.x - gap - size.w, y },
    right = { x: pc.x + pc.w + gap, y },
    hasLeft = left.x >= free.x;
  if (size.h > free.h) {
    return null;
  }
  if (hasLeft && !covers(left, size, monitor)) {
    return left;
  }
  if (right.x + size.w <= free.x + free.w) {
    return right;
  }
  if (!hasLeft) {
    return null;
  }
  const top = (tag ?? pc).y - gap - size.h;
  return inside({ x: pc.x + pc.w / 2 - size.w / 2, y: top >= free.y ? top : y }, size, room);
}

/** The plate of a machine whose case `pc` is in view: over the case, but beside the tag where it would cover it. */
export function platePlace(
  pc: place.Rect,
  size: Size,
  room: Room & { index: number; tag: place.Rect | null },
): Point | null {
  const over = tagPlace(pc, size, room);
  return over && room.tag && covers(over, size, room.tag) ? otherPlace(room.tag, size, room) : over;
}

/** The warnings of a server: under its tag (its rack fills the view, or stands at a wall). Null: the tag has no place. */
export const hangPlace = (tag: place.Rect | null, size: Size, room: Room): Point | null =>
  tag && inside({ x: tag.x + tag.w / 2 - size.w / 2, y: tag.y + tag.h + room.gap / 2 }, size, room);

/** The pill: right of the heap, or left of it at the edge of the screen. Null: the heap is out of view. */
export function pillPlace(heap: place.Rect, size: Size, room: Room): Point | null {
  const { free, gap } = room;
  if (!place.overlaps(heap, free)) {
    return null;
  }
  const right = heap.x + heap.w + gap,
    x = right + size.w <= free.x + free.w ? right : heap.x - gap - size.w;
  return inside({ x, y: heap.y + heap.h / 2 - size.h / 2 }, size, room);
}

/**
 * The list: left of the case and level with the heap. Where that would cover the monitor's picture: right of the pill, as low as the free
 * area lets it, over the lower case and the drawers. With no room there (a phone): over the heap.
 */
export function listPlace(
  heap: place.Rect,
  size: Size,
  room: Room & { pc: place.Rect | null; pill: place.Rect | null; monitor: place.Rect | null },
): Point {
  const { free, gap, pc, pill } = room,
    edge = Math.min(heap.x, pc?.x ?? heap.x) - gap,
    left = inside({ x: edge - size.w, y: heap.y + heap.h - size.h }, size, room);
  if (edge - size.w >= free.x && !covers(left, size, room.monitor)) {
    return left;
  }
  const x = Math.max(heap.x + heap.w, pill ? pill.x + pill.w : 0) + gap;
  if (x + size.w <= free.x + free.w) {
    return inside({ x, y: pill?.y ?? heap.y }, size, room);
  }
  return inside({ x: heap.x + heap.w / 2 - size.w / 2, y: heap.y - gap - size.h }, size, room);
}

/** A box that would stand under the guide's card goes down below it, where the free area has the room. */
export function underCard(at: Point, size: Size, { free, gap, card }: Room & { card: place.Rect }): Point {
  const y = card.y + card.h + gap;
  return place.overlaps({ ...at, ...size }, card) && y + size.h <= free.y + free.h ? { x: at.x, y } : at;
}

/** A box that would stand under the messages at the top of the screen goes down until it is clear of them. */
export function belowMessages(at: Point, size: Size, messages: place.Rect & { gap: number }): Point {
  return place.overlaps({ ...at, ...size }, messages) ? { x: at.x, y: messages.y + messages.h + messages.gap } : at;
}
