// The short line from a tag to its part, for a tag that does not stand at it. Pure.
import type { Rect } from '@/core/ui/place';

export interface Line {
  x: number;
  y: number;
  /** Radians. */
  turn: number;
  length: number;
}

/** The line ends this far in from the part's edge, in shares of its size. */
const INSIDE = 0.3;

const clamp = (v: number, from: number, size: number): number => Math.min(Math.max(v, from), from + size);

/** How far apart two rects are, along the axis where they are the farthest apart; 0 when they touch. */
const apart = (a: Rect, b: Rect): number =>
  Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));

/** The middle of the tag is out of the case. */
function outOf(tag: Rect, home: Rect | null | undefined): boolean {
  const x = tag.x + tag.w / 2,
    y = tag.y + tag.h / 2;
  return home ? clamp(x, home.x, home.w) !== x || clamp(y, home.y, home.h) !== y : false;
}

/** Null: the tag stands at its part and in the case, so it needs no line. */
export function leaderOf(tag: Rect, part: Rect, { gap, home }: { gap: number; home?: Rect | null }): Line | null {
  const off = apart(tag, part);
  if (off === 0 || (off <= gap * 1.5 && !outOf(tag, home))) {
    return null;
  }
  const endX = clamp(tag.x + tag.w / 2, part.x + part.w * INSIDE, part.w * (1 - 2 * INSIDE)),
    endY = clamp(tag.y + tag.h / 2, part.y + part.h * INSIDE, part.h * (1 - 2 * INSIDE));
  const x = clamp(endX, tag.x, tag.w),
    y = clamp(endY, tag.y, tag.h);
  return { x, y, turn: Math.atan2(endY - y, endX - x), length: Math.hypot(endX - x, endY - y) };
}
