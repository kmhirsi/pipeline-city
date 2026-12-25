// Where the pills and cards of the Performance overlay stand: at their part, clear of each other and of the HUD, over as little of the machine as they can.
// Pure. All numbers are client pixels measured from the page and the renderer.
import * as place from '@/core/ui/place';
import { clip } from './perfLevel';

type Rect = place.Rect;

export interface Box {
  id: string;
  w: number;
  h: number;
  /** The part on screen. */
  part: Rect;
  /** The place it has now (`Spot.slot`): it stays there while it can. */
  was?: string | undefined;
}

export interface Spot {
  x: number;
  y: number;
  slot: string;
}

export interface Field {
  /** The area no panel covers. */
  free: Rect;
  gap: number;
  /** What no box may cover: the tag of the PC, what the tutorial points at. */
  blocked: readonly Rect[];
  /** Every part on screen: a box covers as little of them as it can. */
  parts: readonly Rect[];
  /** The case: a box stands in it when it can, not over the desk. */
  home?: Rect | null;
}

const SIDES = ['below', 'right', 'left', 'above', 'on'] as const;
type Side = (typeof SIDES)[number];

/** Where along its side a box stands: at the middle, at an end, or a little up or down from the middle (a share of its height: three drives lie closer together than three boxes). */
interface Along {
  key: string;
  at: number;
  nudge: number;
  cost: number;
}
const ENDS: readonly Along[] = [
  { key: '', at: 0.5, nudge: 0, cost: 0 },
  { key: '-start', at: 0, nudge: 0, cost: 0.08 },
  { key: '-end', at: 1, nudge: 0, cost: 0.08 },
];
const NUDGES: readonly Along[] = [0.4, 0.8, -0.4, -0.8].map((nudge) => ({
  key: `${nudge}`,
  at: 0.5,
  nudge,
  cost: 0.04 + Math.abs(nudge) / 20,
}));
const standsAt = (side: Side): readonly Along[] => (side === 'left' || side === 'right' ? [...ENDS, ...NUDGES] : ENDS);

/** What a place costs besides the parts it covers: the sides in their order, and a place out of the case. */
const SIDE_COST: Record<Side, number> = { below: 0, right: 0.05, left: 0.2, above: 0.25, on: 0.35 };
const OUT_COST = 1.5;
/** What a place away from the part costs: only a box with no other room takes it, with a line to its part. */
const FAR_COST = 2;
/** How far away that is, in heights of the box. */
const FAR = 1.7;
/** What the place it has now is worth: another one must be clearly better, or the box would hop as the camera moves. */
const STAY = 0.45;
/** The least share of a part (or of the free area) that must show: a part at the edge of the view gets no box. */
const IN_VIEW = 0.3;

const area = (r: Rect | null): number => (r ? r.w * r.h : 0);

/** Is enough of the part in the free area to speak of it? */
export function inView(part: Rect, free: Rect): boolean {
  const seen = area(clip(part, free));
  return seen >= IN_VIEW * area(part) || seen >= IN_VIEW * area(free);
}

function at(side: Side, along: Along, { box, part, gap }: { box: Box; part: Rect; gap: number }): Rect {
  const { w, h } = box,
    x = part.x + (part.w - w) * along.at,
    y = part.y + (part.h - h) * along.at + h * along.nudge;
  const spots: Record<Side, [x: number, y: number]> = {
    below: [x, part.y + part.h + gap],
    above: [x, part.y - gap - h],
    right: [part.x + part.w + gap, y],
    left: [part.x - gap - w, y],
    on: [x, part.y + (part.h - h) / 2],
  };
  const [px, py] = spots[side];
  return { x: px, y: py, w, h };
}

/** A box beside its part may slide along it to stay whole in the free area. */
function slide(r: Rect, side: Side, free: Rect): Rect {
  const x = Math.min(Math.max(r.x, free.x), free.x + free.w - r.w),
    y = Math.min(Math.max(r.y, free.y), free.y + free.h - r.h);
  const across = side === 'left' || side === 'right';
  return { ...r, x: across ? r.x : x, y: across || side === 'on' ? y : r.y };
}

export const within = (r: Rect, f: Rect): boolean =>
  r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.w && r.y + r.h <= f.y + f.h;

const grown = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });

/** How much of what a box may hide it hides, and how much of it is out of the case, in shares of the box. */
function harm(r: Rect, { parts, home }: Field): number {
  const covered = parts.reduce((sum, p) => sum + area(clip(p, r)), 0),
    out = home ? area(r) - area(clip(r, home)) : 0;
  return (covered + OUT_COST * out) / area(r);
}

/** Every place of a box, whole in the free area, with what it costs. */
function placesOf(box: Box, field: Field): (Spot & Rect & { cost: number })[] {
  const { free, gap } = field,
    part = clip(box.part, free);
  if (!part || !inView(box.part, free)) {
    return [];
  }
  const near = { key: '', gap, cost: 0 },
    far = { key: '-far', gap: gap + box.h * FAR, cost: FAR_COST };
  return [near, far]
    .flatMap((reach) =>
      SIDES.flatMap((side) =>
        standsAt(side).map((along) => {
          const r = slide(at(side, along, { box, part, gap: reach.gap }), side, free),
            slot = `${side}${along.key}${reach.key}`,
            cost = reach.cost + SIDE_COST[side] + along.cost + harm(r, field) - (slot === box.was ? STAY : 0);
          return { x: r.x, y: r.y, w: r.w, h: r.h, slot, cost };
        }),
      ),
    )
    .filter((r) => within(r, free));
}

/** The best place for one box, or null: it has none. `placed`: the boxes that chose before it. */
function best(box: Box, field: Field, placed: readonly Rect[]): (Spot & Rect) | null {
  const taken = [...placed, ...field.blocked];
  let found: (Spot & Rect) | null = null,
    least = Infinity;
  for (const r of placesOf(box, field)) {
    const room = grown(r, field.gap / 2);
    if (r.cost < least && !taken.some((p) => place.overlaps(p, room))) {
      least = r.cost;
      found = r;
    }
  }
  return found;
}

/** The place of each box, in the order given: the first chooses first. A box with no room has none. */
export function placeAll(boxes: readonly Box[], field: Field): Map<string, Spot> {
  const placed: Rect[] = [];
  const out = new Map<string, Spot>();
  for (const box of boxes) {
    const spot = best(box, field, placed);
    if (spot) {
      placed.push(spot);
      out.set(box.id, { x: spot.x, y: spot.y, slot: spot.slot });
    }
  }
  return out;
}
