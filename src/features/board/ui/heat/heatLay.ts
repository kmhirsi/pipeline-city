// Where the boxes of the Airflow overlay stand: a box at each machine, and in the case the card with the tags of the parts round it. No two in one place. Pure.
// All numbers are client pixels measured from the page and the renderer.
import * as place from '@/core/ui/place';
import { cardSpot, tipSpot } from '../perf/cardSpot';
import { placeChips } from '../perf/chipPlace';
import { clip } from '../perf/perfLevel';
import * as spots from '../perf/perfPlace';

type Rect = place.Rect;
type Spot = spots.Spot;
type Size = Pick<Rect, 'w' | 'h'>;

export interface MachineAt extends Size {
  id: string;
  /** The case, the rack or the server on screen. */
  at: Rect;
  side: 'over' | 'beside';
  was?: string | undefined;
}

interface Area {
  free: Rect;
  gap: number;
  blocked: readonly Rect[];
}

/** What the place it has now is worth, and what it costs to hide a machine whole (in steps of the list of places). */
const STAY = 1.5;
const HIDE = 6;
/** So many heights further up or down a box looks for room. */
const TIERS = [0, 1, 2, 3];

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(lo, hi), Math.max(lo, v));
const share = (r: Rect, over: Rect): number => {
  const c = clip(over, r);
  return c ? (c.w * c.h) / (r.w * r.h) : 0;
};
const grown = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });

/** The places of a box at its machine, the best first. */
function placesAt({ w, h, at, side }: MachineAt, gap: number): Spot[] {
  const mid = at.x + (at.w - w) / 2,
    right = at.x + at.w + gap,
    left = at.x - gap - w,
    level = at.y + (at.h - h) / 2;
  const beside: Spot[] = [
      { slot: 'right', x: right, y: level },
      { slot: 'left', x: left, y: level },
      { slot: 'on', x: at.x + at.w - w - gap, y: level },
    ],
    row = (slot: string, y: number): Spot[] => [
      { slot, x: mid, y },
      { slot: `${slot}-start`, x: at.x, y },
      { slot: `${slot}-end`, x: at.x + at.w - w, y },
    ];
  const over = TIERS.flatMap((k) => row(`above${k}`, at.y - gap - h - k * (h + gap))),
    under = TIERS.flatMap((k) => row(`below${k}`, at.y + at.h + gap + k * (h + gap)));
  return side === 'over'
    ? [...over.slice(0, 3), ...beside, ...over.slice(3), ...under]
    : [...beside, ...over, ...under];
}

/** The place of each box, in the order given: the first chooses first. A box with no room has none, and so has one whose machine is out of view. */
export function layMachines(boxes: readonly MachineAt[], { free, gap, blocked }: Area): Map<string, Spot> {
  const taken = [...blocked],
    out = new Map<string, Spot>();
  for (const box of boxes) {
    const { w, h, at } = box;
    if (!place.overlaps(at, free) || w > free.w || h > free.h) {
      continue;
    }
    const others = boxes.filter((b) => b !== box && place.overlaps(b.at, free)).map((b) => b.at);
    let best: (Spot & Rect) | null = null,
      least = Infinity;
    for (const [k, p] of placesAt(box, gap).entries()) {
      const r = {
          w,
          h,
          x: clamp(p.x, free.x, free.x + free.w - w),
          y: clamp(p.y, free.y, free.y + free.h - h),
        },
        hides = Math.max(...[at, ...others].map((o) => share(r, o))),
        cost = k + HIDE * hides - (p.slot === box.was ? STAY : 0);
      if (cost < least && !taken.some((t) => place.overlaps(t, grown(r, gap / 2)))) {
        least = cost;
        best = { ...r, slot: p.slot };
      }
    }
    if (best) {
      taken.push(best);
      out.set(box.id, { x: best.x, y: best.y, slot: best.slot });
    }
  }
  return out;
}

/** The card stands beside the machine; with no room there, in a corner clear of the hot parts, and on a narrow screen at the bottom. */
export function cardPlace(
  size: Size & { was?: string | undefined },
  { free, gap, home, keep }: { free: Rect; gap: number; home: Rect | null; keep: readonly Rect[] },
): Spot {
  const { w, h, was } = size,
    y = home ? clamp(home.y + 2 * gap, free.y, free.y + free.h - h) : free.y,
    sides = home
      ? [
          { slot: 'beside', x: home.x + home.w + 2 * gap, y },
          { slot: 'before', x: home.x - 2 * gap - w, y },
        ]
      : [];
  const fits = sides.filter(
    (s) => h <= free.h && spots.within({ ...s, w, h }, free) && !keep.some((k) => place.overlaps(k, { ...s, w, h })),
  );
  return fits.find((s) => s.slot === was) ?? fits[0] ?? cardSpot({ w, h }, { free, keep, was });
}

/** The small card of a tag: on the first side that is clear of `keep` (the tags of the hot parts, the card), or on the first where it fits. */
export function tipPlace(
  size: Size,
  tag: Rect,
  { free, gap, keep }: { free: Rect; gap: number; keep: readonly Rect[] },
): Spot {
  for (const side of ['right', 'left', 'below', 'above'] as const) {
    const { x, y, side: got } = place.placePopup(tag, size, { free, gap, order: [side] });
    if (got === side && !keep.some((k) => place.overlaps(k, { x, y, w: size.w, h: size.h }))) {
      return { slot: 'tip', x, y };
    }
  }
  return tipSpot(size, tag, { free, gap });
}

export interface TagAt extends spots.Box {
  /** A part near its limit: it has its name, and it chooses first. */
  hot: boolean;
}

/** The tags of the parts: the hot ones beside their parts, then the small ones on theirs, all clear of `field.blocked`. */
export function layTags(tags: readonly TagAt[], field: spots.Field): Map<string, Spot> {
  const seen = tags.filter((t) => spots.inView(t.part, field.free)),
    hot = seen.filter((t) => t.hot),
    first = spots.placeAll(hot, field);
  const taken = hot.flatMap(({ id, w, h }) => {
    const s = first.get(id);
    return s ? [grown({ x: s.x, y: s.y, w, h }, field.gap / 4)] : [];
  });
  const rest = placeChips(
    seen.filter((t) => !t.hot),
    { ...field, blocked: [...field.blocked, ...taken] },
  );
  return new Map([...first, ...rest]);
}
