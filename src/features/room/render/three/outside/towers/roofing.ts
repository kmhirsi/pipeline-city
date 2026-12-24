// A roof being filled (`roof.ts` places its pieces: `bulkhead.ts` its bulkhead, lamps and aerials, `solar.ts` its panels, `plant.ts` and
// `tank.ts` the rest): what each piece reads, and what they share (a rect's middle, a machine's paint, a lamp's colour, the flashing).
import { Color } from 'three';
import { rng } from '../plan';
import { inset, Kind } from './basics';
import type { Mass } from './mass';
import type { Building, Lamp, Place, Rect } from './types';

/** A roof being filled: its rect r at height y, its sizes, its building and stream, `fine` (near enough for the small things), `close` (for the smallest), and its places. */
export interface Roof {
  m: Mass;
  r: Rect;
  y: number;
  w: number;
  d: number;
  /** A roof's share of things grows with its size. */
  large: number;
  /** An old building's roof, of brick or stone: a tank, chimneys and a brick bulkhead, little plant. */
  old: boolean;
  /** An office's large roof: the ducts, the cooling towers and most of the plant boxes are here. */
  heavy: boolean;
  b: Building;
  rand: () => number;
  fine: boolean;
  close: boolean;
  place: Place;
  /** The roof's lamps: a piece that has one adds it (`relight.ts` gives each face its nearest two). */
  lamps: Lamp[];
  /** The stream of the roof's fittings (its lights, ladders, terrace, pipes): the building's own stream keeps its draws, so its top is the same. */
  more: () => number;
}

/** A roof's second stream (`Roof.more`), from its building's seed. */
export const secondStream = (b: Building): (() => number) => rng(b.seed * 41 + 9);

/** The middle of a rect. */
export const midOf = (q: Rect): [number, number] => [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2];

/** The paints of a roof's machines: pale greys, one a touch warm. */
const CASINGS = [0x8d_91_96, 0xa2_a4_9f, 0x79_7e_83, 0xb1_b3_af] as const;

/** A machine's paint, picked by t (0 to 1). */
export const casing = (t: number): number => CASINGS[Math.floor(t * CASINGS.length)] ?? CASINGS[0];

/** A lamp's colour by its light (`Mass.lamps`): warm at 1, cold at 2, as the shader's `fLamp` lights the roof by it. */
export const lampColor = (light: number): Color => new Color(1, 0.74, 0.46).lerp(new Color(0.62, 0.8, 1), light - 1);

/** A roof's membrane turned up the inner face of the rect r's walls (`out`: up the outer face) to h over y, under a metal bar: its flashing. */
export function flashing(m: Mass, r: Rect, { y, h, out = false }: { y: number; h: number; out?: boolean }): void {
  const k = out ? -0.04 : 0.04,
    face = inset(r, k),
    bar = inset(r, k * 1.25);
  m.set(0x50_53_56, Kind.Plain).box(face, [y, y + h], { inward: !out });
  m.set(0x9f_a3_a6, Kind.Plain).box(bar, [y + h, y + h + 0.05], { inward: !out });
  if (out) {
    m.ring(bar, -k * 1.25, y + h + 0.05);
  } else {
    m.ring(r, k * 1.25, y + h + 0.05);
  }
}
