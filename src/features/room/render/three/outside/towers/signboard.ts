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
/** A neon tube's light where the brand has no bright second paint: a pink, a green-blue, an amber, a violet. */
const TUBES = [0xff_2e_88, 0x1e_e6_e0, 0xff_a0_2a, 0x9a_5c_ff] as const;
/** The makes as the shader knows them (`shaderSign.ts`): a board's `look.w`. */
const MAKES = { letters: 0, box: 1, wall: 2, line: 3 } as const;

/**
 * A sign's board: its rect and heights, its brand, and the walls that show its print (`faces`). `lit`: a backlit box in the brand's
 * field; else a dark board with letters of light. `make`: an LED wall with a slow picture (`wall`), or a tube of neon round the letters
 * on a dark board (`line`), whatever `lit` says. `field`, `ink`: its own paints, not the brand's. `on`: the wall it hangs from, which
 * takes its light.
 */
export interface Sign {
  rect: Rect;
  y: readonly [number, number];
  brand: number;
  lit: boolean;
  make?: 'wall' | 'line';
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
  /** A second stream, for the makes and the signs that came later: the first one's draws stay as they were. */
  q: () => number;
  share: number;
  y0: number;
  /** Near the window: its boards are dark, with letters of light. */
  near: boolean;
  brand: () => number;
  tall: (w: number) => number;
}

/** How light a colour (sRGB hex) is: its channels' sum. */
const light = (hex: number): number => (hex >> 16) + ((hex >> 8) & 0xff) + (hex & 0xff);

/**
 * A sign's two paints and the colour of its light: its own paints, or its brand's. On a dark board the brand's lighter paint is the
 * letters' light; a tube is the brand's other paint if that is a bright one, else a neon colour.
 */
function paints({ brand, lit, make, field, ink }: Sign): readonly [field: number, ink: number, glow: number] {
  const b = BRANDS[brand % BRANDS.length];
  if (!b) {
    return [DARK, 0xff_ff_ff, 0xff_ff_ff];
  }
  const [hi, lo] = light(b.field) > light(b.ink) ? [b.field, b.ink] : [b.ink, b.field];
  if (make === 'wall') {
    return [b.field, b.ink, light(lo) > 150 ? lo : hi];
  }
  if (make === 'line') {
    const tube = light(lo) > 260 ? lo : (TUBES[brand % TUBES.length] ?? hi);
    return [tube, ink ?? hi, tube];
  }
  return lit ? [field ?? b.field, ink ?? b.ink, field ?? b.field] : [field ?? DARK, ink ?? hi, ink ?? hi];
}

/** A sign's light on the wall it hangs from. */
function wash(m: Mass, s: Sign, colour: number): void {
  const { rect: r, on, lit, make } = s;
  if (!on) {
    return;
  }
  const xs = on.fixed === 'z',
    box = make === 'wall' || (lit && make !== 'line');
  m.washes.push({
    ...on,
    mid: xs ? (r.x0 + r.x1) / 2 : (r.z0 + r.z1) / 2,
    half: xs ? (r.x1 - r.x0) / 2 : (r.z1 - r.z0) / 2,
    y0: s.y[0],
    y1: s.y[1],
    colour,
    seed: s.brand + 0.37,
    box,
    // (a white box's light is all three channels: the same strength reads as fog on the wall)
    gain: (on.gain ?? 1) * (box && light(colour) > 560 ? 0.5 : 1),
  });
}

/** A sign's board: its print on its `faces`, its other faces a dark case. */
export function board(m: Mass, s: Sign): void {
  const {
      rect: r,
      y: [y0, y1],
      brand,
      faces,
    } = s,
    [field, ink, glow] = paints(s),
    make = MAKES[s.make ?? (s.lit ? 'box' : 'letters')];
  let wall = 0;
  wash(m, s, glow);
  m.set(field, Kind.Sign, { seed: brand + 0.37, tint: ink, refl: brand });
  m.box(r, [y0, y1], {
    top: true,
    fit: (len) => {
      const look: Look = faces.includes(wall) ? [len, y1 - y0, y0, make] : [1, 1, 0, -1];
      m.lk = look;
      wall++;
    },
  });
}
