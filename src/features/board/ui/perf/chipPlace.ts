// Where the chips of the parts that rest stand: on the part itself, or a step from its middle when something is there. Pure.
import * as place from '@/core/ui/place';
import { clip } from './perfLevel';
import * as spots from './perfPlace';

type Spot = spots.Spot;

/** The steps from the middle, in sizes of the chip, the nearest first. */
const STEPS = [
  [0, 0],
  [1.2, 0],
  [-1.2, 0],
  [0, 1.2],
  [0, -1.2],
  [2.4, 0],
  [-2.4, 0],
  [0, 2.4],
  [0, -2.4],
] as const;

/** The place of each chip, in the order given. A chip with no room has none. */
export function placeChips(boxes: readonly spots.Box[], { free, blocked, home }: spots.Field): Map<string, Spot> {
  const taken = [...blocked],
    inside = home ? clip(home, free) : null,
    out = new Map<string, Spot>();
  for (const { id, w, h, part } of boxes) {
    // (a chip stays in the case when its part shows there)
    const area = inside && clip(part, inside) ? inside : free;
    const x = part.x + (part.w - w) / 2,
      y = part.y + (part.h - h) / 2;
    const steps = STEPS.map(([right, down]) => ({
      slot: `on${right},${down}`,
      box: { x: x + right * w, y: y + down * h, w, h },
    }));
    const found = steps.find((s) => spots.within(s.box, area) && !taken.some((t) => place.overlaps(t, s.box)));
    if (found) {
      taken.push(found.box);
      out.set(id, { x: found.box.x, y: found.box.y, slot: found.slot });
    }
  }
  return out;
}
