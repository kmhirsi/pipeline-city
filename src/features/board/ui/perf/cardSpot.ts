// Where the full card stands: beside its pill, or in a corner of the free area when the part fills the view; and the line of a PC that is off. Pure.
import * as place from '@/core/ui/place';
import type { Spot } from './perfPlace';

type Rect = place.Rect;
type Size = Pick<Rect, 'w' | 'h'>;

/** Beside the pill, whole in the free area. */
export function tipSpot(size: Size, pill: Rect, { free, gap }: { free: Rect; gap: number }): Spot {
  const p = place.placePopup(pill, size, { free, gap });
  return { x: p.x, y: p.y, slot: 'tip' };
}

const CORNERS = [
  ['top-right', 1, 0],
  ['top-left', 0, 0],
  ['bottom-right', 1, 1],
  ['bottom-left', 0, 1],
] as const;
/** A card wider than this share of the area leaves no room beside it. */
const NARROW = 0.7;

/**
 * The first corner, from the top right, where the card covers none of `keep` (the marks on the die, messages, tabs); the first when all do. In a narrow area it stands at
 * the bottom, in the middle. `was`: the corner it has now, which it keeps while it can.
 */
export function cardSpot({ w, h }: Size, view: { free: Rect; keep: readonly Rect[]; was?: string | undefined }): Spot {
  const { free, keep, was } = view;
  if (w > free.w * NARROW) {
    return { x: free.x + (free.w - w) / 2, y: free.y + free.h - h, slot: 'bottom' };
  }
  const spots = CORNERS.map(([slot, right, down]) => ({
    slot,
    x: free.x + right * (free.w - w),
    y: free.y + down * Math.max(0, free.h - h),
  }));
  const clear = spots.filter((s) => !keep.some((k) => place.overlaps(k, { x: s.x, y: s.y, w, h })));
  return clear.find((s) => s.slot === was) ?? clear[0] ?? spots[0] ?? { x: free.x, y: free.y, slot: 'none' };
}

/** Low in the middle, over the bottom bar and over what stands there (`blocked`: the count of the USB keys). */
export function offSpot({ w, h }: Size, free: Rect, blocked: readonly Rect[]): Spot {
  const x = free.x + (free.w - w) / 2;
  let y = free.y + free.h - h;
  for (const b of blocked.toSorted((p, q) => q.y - p.y)) {
    if (place.overlaps(b, { x, y, w, h })) {
      y = b.y - h - h / 4;
    }
  }
  return { x, y, slot: 'off' };
}
