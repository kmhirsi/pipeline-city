// Where the marks of the alerts stand (docs/UI.md "Alert marks"): each on its part or over its small socket, and near ones as one with a count. Pure.
// All numbers are client pixels measured from the page and the renderer, not design sizes.
import * as place from '@/core/ui/place';
import type { AlertLevel } from '../../sim/alerts/types';

/** One alert to mark: its key and where its part is on screen. */
export interface Mark {
  id: string;
  level: AlertLevel;
  rect: place.Rect;
}

/** One badge: the alerts it stands for (the worst first, its key) and its middle. */
export interface Badge {
  key: string;
  ids: string[];
  level: AlertLevel;
  x: number;
  y: number;
}

/** A side of a part this many badges long has room for one on it. */
const ROOMY = 2.2;
/** How far inside the edge of a large part the badge's middle is, in badges. */
const INSET = 0.7;
/** Badges nearer than this (in badges, middle to middle) are one; two that are one part again only from `SPLIT`, so a slow turn does not flicker. */
const MERGE = 1.15;
const SPLIT = 1.45;

/** The badge's middle: near the top right corner of a large part, on a narrow one, over a small one. Null: the part is not in the free area. */
export function spotOf(rect: place.Rect, size: number, free: place.Rect): { x: number; y: number } | null {
  if (!place.overlaps(rect, free)) {
    return null;
  }
  const wide = rect.w > size * ROOMY,
    tall = rect.h > size * ROOMY,
    // (of a part larger than the view, the part of it that shows)
    right = Math.min(rect.x + rect.w, free.x + free.w),
    top = Math.max(rect.y, free.y);
  const x = wide ? right - size * INSET : rect.x + rect.w / 2;
  if (!wide && !tall) {
    return whole({ x, y: rect.y - size * INSET }, size, free);
  }
  return whole({ x, y: tall ? top + size * INSET : rect.y + rect.h / 2 }, size, free);
}

/** The spot when the whole badge is in the free area. */
function whole(p: { x: number; y: number }, size: number, free: place.Rect): { x: number; y: number } | null {
  const half = size / 2,
    inX = p.x - half >= free.x && p.x + half <= free.x + free.w,
    inY = p.y - half >= free.y && p.y + half <= free.y + free.h;
  return inX && inY ? p : null;
}

const RANK: Record<AlertLevel, number> = { bad: 0, warn: 1 };

/** The badges of these marks. `size`: a badge's side; `free`: the area no panel covers; `was`: the badges before, so two that were one stay one a little longer. */
export function badgesOf(
  marks: readonly Mark[],
  { size, free }: { size: number; free: place.Rect },
  was: readonly Badge[] = [],
): Badge[] {
  const out: Badge[] = [];
  for (const m of marks.toSorted((a, b) => RANK[a.level] - RANK[b.level])) {
    const at = spotOf(m.rect, size, free);
    if (at) {
      const near = out.find((b) => {
        const together = was.some((w) => w.ids.includes(m.id) && w.ids.includes(b.key));
        return Math.max(Math.abs(b.x - at.x), Math.abs(b.y - at.y)) < size * (together ? SPLIT : MERGE);
      });
      if (near) {
        near.ids.push(m.id);
      } else {
        out.push({ key: m.id, ids: [m.id], level: m.level, ...at });
      }
    }
  }
  return out;
}

/** The same badges with the same alerts: only their places changed. */
export const sameBadges = (a: readonly Badge[], b: readonly Badge[]): boolean =>
  a.length === b.length && a.every((x, i) => x.ids.join(' ') === b[i]?.ids.join(' '));
