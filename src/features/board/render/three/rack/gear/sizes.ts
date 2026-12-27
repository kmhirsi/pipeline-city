// The power strips' measures and the places of their outlets (mm). Pure data: the strips' models and the leads that end in them read it.
import { UNIT } from '../plan';

/** The upright strip: its box, its outlets in groups of six, their pitch. `x`: its middle, off the rack's; `z`: its face at the rack's rear; `foot`: over the floor. */
export const UPRIGHT = { w: 50, d: 45, end: 160, pitch: 31, group: 6, gap: 26, x: 277, z: -2, foot: 110 } as const;
/** The 1 unit strip: its box between the posts, its eight outlets; `z`: its face in the rack, which stands back so that the plugs stay inside the rack's depth. */
export const FLAT = { w: 438, h: UNIT - 1.2, d: 45, x0: -40, pitch: 31, n: 8, z: 60 } as const;
/** Where the 1 unit strip's own lead leaves its face, in its own frame. */
export const FLAT_CORD = { x: 205, y: 21 } as const;
export const FLAT_OUTLET_Y = FLAT.h / 2 - 1.4;

/** The outlets' middles along an upright strip `len` long (mm from its foot): as many whole groups as fit. */
export function outletsUp(len: number): number[] {
  const { end, pitch, group, gap } = UPRIGHT,
    span = group * pitch + gap,
    n = Math.max(1, Math.floor((len - end + gap - 20) / span));
  return Array.from({ length: n * group }, (_, k) => 40 + k * pitch + Math.floor(k / group) * gap);
}
/** The outlets' middles across the 1 unit strip, in its own frame. */
export const outletsAcross = (): number[] => Array.from({ length: FLAT.n }, (_, k) => FLAT.x0 + k * FLAT.pitch);
