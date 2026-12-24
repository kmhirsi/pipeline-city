// The shape a building's walls rise in (`plan.ts` asks for it): stages one on the other, each drawn in from the one below. An American
// town of the grid: a low building is one sheer box to its lot's lines; a brick or stone block of some height steps back near its top; a
// masonry tower stands on a tall street wall and steps back to its shaft; a glass or concrete tower is a sheer box or a slab. Pure.
import type * as gridTypes from './plangrid';
import type { Style } from './planlook';

/** One stage of a building: its footprint, from y0 up to y1. */
export interface Tier extends gridTypes.Rect {
  y0: number;
  y1: number;
}

/** The floor level nearest to height `y`. */
export const atFloor = (y: number, storey: number): number => Math.round(y / storey) * storey;

/** A stage's top (m), and how far it is drawn in from the stage below: at its ends (x), and at its long sides (z; as x when left out). */
type Stage = readonly [top: number, kx: number, kz?: number];

/** A stage is at least this wide (m). A building of this height (m) or more, on a lot this wide, steps back near its top or is a tower. */
const LEAST = 10,
  MID = 38,
  MID_WIDE = 18,
  TOWER = 60;

/**
 * Stages one on the other, up to `h`. One too thin or under a storey high is left out, and the stage below goes up in its place: the last
 * stage built always ends at `h`.
 */
function stack(lot: gridTypes.Rect, stages: readonly Stage[], { h, storey }: { h: number; storey: number }): Tier[] {
  const out: Tier[] = [];
  let rect = lot,
    y0 = 0;
  for (const [top, kx, kz = kx] of stages) {
    const next = { x0: rect.x0 + kx, x1: rect.x1 - kx, z0: rect.z0 + kz, z1: rect.z1 - kz },
      y1 = Math.min(h, atFloor(top, storey));
    if (y1 - y0 < storey || Math.min(next.x1 - next.x0, next.z1 - next.z0) < LEAST) {
      continue;
    }
    out.push({ ...next, y0, y1 });
    rect = next;
    y0 = y1;
  }
  const last = out.at(-1);
  if (!last) {
    return [{ ...lot, y0: 0, y1: h }];
  }
  last.y1 = h;
  return out;
}

/** What a shape is drawn from: the lot's shorter side, the height, a storey (m), the random source. */
interface Draw {
  w: number;
  h: number;
  storey: number;
  r: () => number;
}

/**
 * A brick or stone tower. A third each: the street wall to half its height, then short stages back to the shaft (the stepped tower the
 * old zoning law drew); a lower base under a slim shaft that steps in again at its head; a sheer block with two small steps at its top.
 */
function masonryTower({ w, h, storey, r }: Draw): Stage[] {
  const form = r(),
    k = 2.5 + r() * 2,
    step = Math.max(storey * 2, h * (0.05 + r() * 0.04));
  if (form < 0.38) {
    const base = h * (0.42 + r() * 0.18),
      head: Stage[] = r() < 0.5 ? [[h * 0.9, k]] : [];
    return [[base, 0], [base + step, k], [base + step * 2, k], ...head, [h, k * 0.8]];
  }
  if (form < 0.72) {
    const base = Math.max(storey * 6, h * (0.22 + r() * 0.16));
    return [
      [base, 0],
      [base + step, k],
      [h * (0.84 + r() * 0.08), w * (0.08 + r() * 0.08)],
      [h, k * 0.8],
    ];
  }
  const top = h * (0.8 + r() * 0.1);
  return [
    [top, 0],
    [(top + h) / 2, k * 0.8],
    [h, k * 0.8],
  ];
}

/**
 * A glass or concrete tower: more than half a sheer box from the pavement; some a slab, thin one way, over a low base on the whole lot; the
 * rest a box with one stage set back at its top.
 */
function sheerTower({ w, h, storey, r }: Draw): Stage[] {
  const form = r();
  if (form < 0.55) {
    return [[h, 0]];
  }
  if (form < 0.8) {
    return [
      [storey * (1 + Math.floor(r() * 2)), 0],
      [h, 2 + r() * 3, w > 34 ? w * (0.12 + r() * 0.1) : 2 + r() * 3],
    ];
  }
  return [
    [h * (0.8 + r() * 0.1), 0],
    [h, 3 + r() * 2],
  ];
}

/** A brick or stone block of some height: more than half step back once or twice in their last storeys, the rest end sheer. */
function midBlock({ h, storey, r }: Draw): Stage[] {
  const k = 2.2 + r() * 1.4,
    top = h - storey * (2 + Math.floor(r() * 4));
  if (r() > 0.58) {
    return [[h, 0]];
  }
  return r() < 0.5
    ? [
        [top, 0],
        [h, k],
      ]
    : [
        [top, 0],
        [(top + h) / 2, k],
        [h, k],
      ];
}

/** The stages of a building `h` high on its lot, by its walls: `tower` for one of the skyline's. */
export function massOf(
  lot: gridTypes.Rect,
  r: () => number,
  { h, storey, style, tower }: { h: number; storey: number; style: Style; tower: boolean },
): Tier[] {
  const w = Math.min(lot.x1 - lot.x0, lot.z1 - lot.z0),
    masonry = style === 'tile' || style === 'grid',
    draw: Draw = { w, h, storey, r };
  if (tower && h > TOWER && w > 24) {
    return stack(lot, masonry ? masonryTower(draw) : sheerTower(draw), { h, storey });
  }
  if (masonry && h >= MID && w >= MID_WIDE) {
    return stack(lot, midBlock(draw), { h, storey });
  }
  return [{ ...lot, y0: 0, y1: h }];
}
