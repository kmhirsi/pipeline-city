// Which level of detail the Performance overlay shows: the step of the View ladder, or one part when it fills the view. Pure.
import type { Rect } from '@/core/ui/place';
import * as ladder from '../viewStep';

/** `part:<id>`: the full card of one part. */
export type PerfLevel = 'room' | 'case' | 'board' | `part:${string}`;

/** A part owns the view from this share of the free area (its longer side), and keeps it down to the second one. */
const PART_IN = 0.62;
const PART_OUT = 0.5;

export interface PerfView {
  /** The board's size as a share of the free area, as the View ladder reads it. */
  share: number;
  /** The camera is at the room view. */
  room: boolean;
  free: Rect;
  /** Where each part is on screen. */
  parts: { id: string; rect: Rect }[];
}

/** The part of `r` inside `free`; null when it is out of it. */
export function clip(r: Rect, free: Rect): Rect | null {
  const x = Math.max(r.x, free.x),
    y = Math.max(r.y, free.y),
    w = Math.min(r.x + r.w, free.x + free.w) - x,
    h = Math.min(r.y + r.h, free.y + free.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

const holdsCentre = (r: Rect, f: Rect): boolean => {
  const cx = f.x + f.w / 2,
    cy = f.y + f.h / 2;
  return r.x <= cx && r.x + r.w >= cx && r.y <= cy && r.y + r.h >= cy;
};

/** How much of the free area a part fills along its longer side; 0 when the view's centre is not on it. */
function fill(rect: Rect, free: Rect): number {
  const c = clip(rect, free);
  return c && holdsCentre(c, free) ? Math.max(c.w / free.w, c.h / free.h) : 0;
}

/** The one part in view, if there is one. The part shown now stays until it is clearly smaller; of two others the smaller one is meant (it lies on the other). */
function partIn({ free, parts }: PerfView, was: PerfLevel | null): PerfLevel | null {
  const kept = parts.find((p) => was === `part:${p.id}`);
  if (kept && fill(kept.rect, free) >= PART_OUT) {
    return `part:${kept.id}`;
  }
  const [first] = parts
    .filter((p) => fill(p.rect, free) >= PART_IN)
    .toSorted((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h);
  return first ? `part:${first.id}` : null;
}

/** The step that a level belongs to, for the hold at a border. The die's step has no level of its own: with no part in view it is the board's. */
const stepOf = (was: PerfLevel | null): ladder.Step | null =>
  was === 'room' || was === 'case' || was === 'board' || was === null ? was : 'board';

export function levelAt(view: PerfView, was: PerfLevel | null): PerfLevel {
  const step = ladder.heldStep(view.share, view.room, stepOf(was));
  if (step === 'room' || step === 'case') {
    return step;
  }
  return partIn(view, was) ?? 'board';
}
