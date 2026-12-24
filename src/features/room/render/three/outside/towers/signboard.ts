// A sign's board (`signs.ts` and `signhub.ts` hang them): a thin case with a brand's print (`signbrands.ts`) on the faces that show it, and
// its light on the wall it hangs from (`../signlight.ts`).
import { Kind } from './basics';
import type { Mass } from './mass';
import { BRANDS } from './signbrands';
import type { Building, Look, Rect, SignWash, Tier } from './types';

/** The walls of a box, in `wallsOf`'s order: the one toward the window (south), east, away, west. The window sees the south and the west ones. */
export const SOUTH = 0,
  NORTH = 2,
  WEST = 3;

/** A dark board's paint, under letters of light. */
const DARK = 0x0c_0e_12;

/**
 * A sign's board: its rect and heights, its brand, and the walls that show its print (`faces`). `lit`: a lit box (an LED wall, a backlit
 * print) in the brand's field; else a dark board with letters of light. `field`, `ink`: its own paints, not the brand's. `on`: the wall
 * it hangs from, which takes its light.
 */
export interface Sign {
  rect: Rect;
  y: readonly [number, number];
  brand: number;
  lit: boolean;
  faces: readonly number[];
  field?: number;
  ink?: number;
  on?: Pick<SignWash, 'fixed' | 'at' | 'out' | 'cap' | 'gain'>;
}

/** A building's signs being hung: its foot tier, its own stream, how many it has (`share`), the shop fronts' top, and its draws. */
export interface Signing {
  m: Mass;
  b: Building;
  t: Tier;
  r: () => number;
  share: number;
  y0: number;
  /** Near the window: its boards are dark, with letters of light. */
  near: boolean;
  brand: () => number;
  tall: (w: number) => number;
}

/** How light a colour (sRGB hex) is: its channels' sum. */
const light = (hex: number): number => (hex >> 16) + ((hex >> 8) & 0xff) + (hex & 0xff);

/** A sign's two paints: its own, or its brand's; on a dark board the brand's lighter paint is the letters' light. */
function paints({ brand, lit, field, ink }: Sign): readonly [field: number, ink: number] {
  const b = BRANDS[brand % BRANDS.length];
  if (!b) {
    return [DARK, 0xff_ff_ff];
  }
  return lit
    ? [field ?? b.field, ink ?? b.ink]
    : [field ?? DARK, ink ?? (light(b.field) > light(b.ink) ? b.field : b.ink)];
}

/** A sign's board: its print on its `faces`, its other faces a dark case. */
export function board(m: Mass, s: Sign): void {
  const {
      rect: r,
      y: [y0, y1],
      brand,
      lit,
      faces,
      on,
    } = s,
    [field, ink] = paints(s);
  let wall = 0;
  if (on) {
    const xs = on.fixed === 'z';
    m.washes.push({
      ...on,
      mid: xs ? (r.x0 + r.x1) / 2 : (r.z0 + r.z1) / 2,
      half: xs ? (r.x1 - r.x0) / 2 : (r.z1 - r.z0) / 2,
      y0,
      y1,
      colour: lit ? field : ink,
      seed: brand + 0.37,
      box: lit,
      // (a white box's light is all three channels: the same strength reads as fog on the wall)
      gain: (on.gain ?? 1) * (lit && light(field) > 560 ? 0.5 : 1),
    });
  }
  m.set(field, Kind.Sign, { seed: brand + 0.37, tint: ink, refl: brand });
  m.box(r, [y0, y1], {
    top: true,
    fit: (len) => {
      const look: Look = faces.includes(wall) ? [len, y1 - y0, y0, lit ? 1 : 0] : [1, 1, 0, -1];
      m.lk = look;
      wall++;
    },
  });
}
