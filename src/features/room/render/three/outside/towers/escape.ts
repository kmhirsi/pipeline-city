// A brick walk-up's fire escapes (`building.ts`): black iron landings out from the wall the window sees, one at each floor over the shop, a
// rail along each, and the stairs from one to the next, turn and turn about. A few plain quads a floor: the zig-zag is the town's mark, and
// only the near walk-ups have it.
import { rng, STYLES } from '../plan';
import { Kind, Wide } from './basics';
import type { Mass } from './mass';
import type { Building, Tier, UV, V3 } from './types';

/** How far from the window a walk-up has its fire escapes (m), and the storeys of the buildings that have them. */
export const ESCAPES = 450;
const STOREYS = [4, 9] as const;
/** A landing: how far it stands out from the wall, its width (two windows), and its rail's height (m). */
const OUT = 1.05,
  WIDTH = 3.1,
  RAIL = 0.95;
/** The iron's paints: black, most of them; a few a dull red or green. */
const PAINTS = [0x12_13_15, 0x12_13_15, 0x16_17_19, 0x3a_1c_16, 0x1a_2a_22] as const;

const UVS: readonly [UV, UV, UV, UV] = [
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

/** A stair from x a to x b, from the landing at y0 up to the next at y1, out from the wall at z: its tread's slope and its outer stringer. */
function stair(m: Mass, [a, b]: readonly [number, number], [y0, y1, z]: V3): void {
  const run = Math.hypot(b - a, y1 - y0),
    up: V3 = [(a - b) * ((y1 - y0) / run / Math.abs(b - a)), Math.abs(b - a) / run, 0],
    [l, r, yl, yr] = a < b ? [a, b, y0, y1] : [b, a, y1, y0],
    zi = z + OUT * 0.45,
    zo = z + OUT * 0.92;
  m.quad(
    [
      [l, yl, zo],
      [r, yr, zo],
      [r, yr, zi],
      [l, yl, zi],
    ],
    up,
    UVS,
  );
  m.quad(
    [
      [l, yl - 0.32, zo],
      [r, yr - 0.32, zo],
      [r, yr, zo],
      [l, yl, zo],
    ],
    [0, 0, 1],
    UVS,
  );
}

/** One stack of landings centred on x, on the wall at z, a landing at each of the floors `ys`. */
function stack(m: Mass, paint: number, { x, z, ys }: { x: number; z: number; ys: readonly number[] }): void {
  const x0 = x - WIDTH / 2,
    x1 = x + WIDTH / 2;
  for (const [k, y] of ys.entries()) {
    m.set(paint, Kind.Plain).box({ x0, x1, z0: z, z1: z + OUT }, [y - 0.16, y], { top: true });
    // the rail's two bars: each a thin quad that holds a pixel's height far off
    for (const up of [RAIL / 2, RAIL]) {
      m.set(paint, Kind.Plain, { look: [x, y + up, z + OUT, Wide.Up] }).quad(
        [
          [x0, y + up - 0.04, z + OUT],
          [x1, y + up - 0.04, z + OUT],
          [x1, y + up + 0.04, z + OUT],
          [x0, y + up + 0.04, z + OUT],
        ],
        [0, 0, 1],
        UVS,
      );
    }
    const next = ys[k + 1];
    if (next !== undefined) {
      m.set(paint, Kind.Plain);
      stair(m, k % 2 === 0 ? [x0 + 0.5, x1 - 0.5] : [x1 - 0.5, x0 + 0.5], [y, next, z]);
    }
  }
}

/** The fire escapes of a brick walk-up of four to nine storeys, on its wall toward the window: one stack, two on a wide front. */
export function fireEscapes(m: Mass, b: Building, t: Tier): void {
  const { storey, bay } = STYLES[b.style],
    floors = Math.round((t.y1 - t.y0) / storey),
    len = t.x1 - t.x0;
  if (floors < STOREYS[0] || floors > STOREYS[1] || len < 9) {
    return;
  }
  // (a stack sits on the line between two sash windows: half the style's bay, stretched to the wall as `walls` does)
  const pick = rng(b.seed ^ 0xf1_e5),
    n = Math.max(1, Math.round(len / (bay / 2))),
    w = len / n,
    paint = PAINTS[Math.floor(pick() * PAINTS.length)] ?? PAINTS[0],
    ys = Array.from({ length: floors - 1 }, (_, k) => t.y0 + (k + 1) * storey + 0.3);
  const places = len > 20 ? [0.22 + 0.1 * pick(), 0.68 + 0.1 * pick()] : [0.3 + 0.4 * pick()];
  for (const p of places) {
    const at = Math.min(n - 2, Math.max(2, 2 * Math.round((p * n) / 2) + 1));
    stack(m, paint, { x: t.x0 + at * w, z: t.z1, ys });
  }
}
