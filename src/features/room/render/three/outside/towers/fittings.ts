// A near roof's fittings (`roof.ts` makes the last ones after its plant; the plant, the tank and the bulkhead put the others on their own
// things): a lamp's fitting on a face, a red marker lamp, a ladder, a frame's braces; then a roof hatch, a run of pipes on sleepers and
// a terrace: a boarded deck under a pergola with its row of bulbs, a table and chairs, planters. Each lamp sits on a thing and lights
// it and the roof by it (`Roof.lamps`). All draw from the roof's second stream (`Roof.more`), after the plant has its places.
import { inset, Kind, sized, Wide } from './basics';
import { Grille, onTop, onWall } from './grille';
import type { Mass } from './mass';
import { lampColor, midOf } from './roofing';
import type * as roofingTypes from './roofing';
import type { Rect, V3 } from './types';

type Roof = roofingTypes.Roof;

const STEEL = 0x9d_a2_a8,
  DARK = 0x30_33_36,
  TIMBER = 0x6b_52_3c;

/** A lamp's fitting on a face toward the window, its middle at (x, y) on the face at z: a dark housing, its lens; its light falls before it. */
export function fitting({ m, lamps }: Roof, [x, y, z]: V3, light: number): void {
  m.set(DARK, Kind.Plain).box({ x0: x - 0.17, x1: x + 0.17, z0: z, z1: z + 0.12 }, [y - 0.1, y + 0.1], { top: true });
  onWall(
    m,
    {
      feet: [
        [x - 0.14, z + 0.12],
        [x + 0.14, z + 0.12],
      ],
      ys: [y - 0.07, y + 0.07],
    },
    { c: lampColor(light), g: Grille.Lens },
  );
  lamps.push({ p: [x, y - 0.1, z + 0.6], light });
}

/** A red marker lamp on a stub at (x, y, z), on a tank's top or a machine's corner: it holds a pixel far off, and pulses on its own phase. */
export function marker({ m, more }: Roof, [x, y, z]: V3): void {
  m.set(DARK, Kind.Plain).box(sized([x, z], [0.1, 0.1]), [y, y + 0.3]);
  m.set(0x40_08_08, Kind.Beacon, { seed: more(), look: [x, y + 0.42, z, Wide.All] }).box(
    sized([x, z], [0.24, 0.24]),
    [y + 0.3, y + 0.54],
    { top: true },
  );
}

/** A steel ladder flat before a face toward the window: its middle x, the face's z, from y0 up to y1. */
export function ladder(m: Mass, [x, z]: readonly [number, number], ys: readonly [number, number]): void {
  onWall(
    m,
    {
      feet: [
        [x - 0.22, z],
        [x + 0.22, z],
      ],
      ys,
      out: 0.07,
    },
    { c: STEEL, g: Grille.Bars, n: 0 },
  );
}

/** A frame's cross braces between two legs at a and b (x, z), from y0 up to y1, seen from both sides. */
export function braces(
  m: Mass,
  [a, b]: readonly [readonly [number, number], readonly [number, number]],
  ys: readonly [number, number],
): void {
  onWall(m, { feet: [a, b], ys, out: 0 }, { c: DARK, g: Grille.Bars, n: 1 });
  onWall(m, { feet: [b, a], ys, out: 0 }, { c: DARK, g: Grille.Bars, n: 1 });
}

/** A roof hatch: a steel kerb under a lid, a handle on it. */
function hatch({ m, y, more, place }: Roof): void {
  const q = more() < 0.6 ? place(1, 1, more) : null;
  if (q) {
    const [x, z] = midOf(q);
    m.set(0x8b_90_95, Kind.Plain).box(inset(q, 0.08), [y, y + 0.32]);
    m.set(0xa9_ad_b1, Kind.Plain).box(inset(q, 0.04), [y + 0.32, y + 0.38], { top: true });
    m.set(DARK, Kind.Plain).box(sized([x, z + 0.3], [0.3, 0.04]), [y + 0.38, y + 0.43], { top: true });
  }
}

/** A run of pipes along the roof on sleepers: a grey one, and a gas line in yellow; an upstand at each end. */
function pipes({ m, y, w, more, close, place }: Roof): void {
  const l = Math.min(w - 5, 5 + more() * 9),
    q = more() < 0.55 && l > 3 ? place(l, 0.7, more) : null;
  if (!q) {
    return;
  }
  const [, z] = midOf(q);
  for (const [dz, paint, r] of [
    [-0.16, 0x8f_94_99, 0.07],
    [0.14, 0xc9_a2_27, 0.05],
  ] as const) {
    m.set(paint, Kind.Plain).box({ x0: q.x0, x1: q.x1, z0: z + dz - r, z1: z + dz + r }, [y + 0.26, y + 0.26 + 2 * r], {
      top: true,
    });
    for (const x of [q.x0, q.x1]) {
      m.box(sized([x, z + dz], [2 * r, 2 * r]), [y, y + 0.26 + 2 * r]);
    }
  }
  m.set(0x3d_40_43, Kind.Plain);
  for (let x = q.x0 + 0.8, end = close ? q.x1 - 0.5 : q.x0; x < end; x += 2.2) {
    m.box(sized([x, z], [0.2, 0.62]), [y, y + 0.26], { top: true });
  }
}

/** A terrace's pergola over the rect r: four posts, two beams with a row of bulbs on each one's face toward the window, close by its rafters. */
function pergola(roof: Roof, r: Rect, top: number): void {
  const { m, y, close, lamps } = roof;
  m.set(TIMBER, Kind.Plain);
  for (const x of [r.x0 + 0.08, r.x1 - 0.08]) {
    for (const z of [r.z0 + 0.08, r.z1 - 0.08]) {
      m.box(sized([x, z], [0.14, 0.14]), [y, top]);
    }
  }
  for (const z of [r.z0 + 0.08, r.z1 - 0.08]) {
    const beam = { x0: r.x0 - 0.25, x1: r.x1 + 0.25, z0: z - 0.06, z1: z + 0.06 };
    m.set(TIMBER, Kind.Plain).box(beam, [top, top + 0.2], { top: true });
    onWall(
      m,
      {
        feet: [
          [beam.x0 + 0.2, beam.z1],
          [beam.x1 - 0.2, beam.z1],
        ],
        ys: [top + 0.03, top + 0.15],
        out: 0.01,
      },
      { c: lampColor(1), g: Grille.Lens, n: Math.max(2, Math.round((r.x1 - r.x0) / 0.45)) },
    );
  }
  m.set(TIMBER, Kind.Plain);
  for (let x = r.x0 + 0.3, end = close ? r.x1 - 0.2 : r.x0; x < end; x += 0.75) {
    m.box({ x0: x - 0.04, x1: x + 0.04, z0: r.z0 - 0.2, z1: r.z1 + 0.2 }, [top + 0.2, top + 0.32], { top: true });
  }
  const [cx, cz] = midOf(r);
  lamps.push({ p: [cx, top - 0.1, cz], light: 1 });
}

/** A table and two chairs round (x, z) on a deck at height y. */
function seats(m: Mass, [x, y, z]: V3): void {
  m.set(0x2a_2c_2e, Kind.Plain).box(sized([x, z], [0.08, 0.08]), [y, y + 0.7]);
  m.set(0xb8_b2_a4, Kind.Plain).box(sized([x, z], [0.85, 0.85]), [y + 0.7, y + 0.75], { top: true });
  for (const s of [-1, 1]) {
    m.set(0x8a_3f_2c, Kind.Plain).box(sized([x + s * 0.85, z], [0.45, 0.45]), [y + 0.4, y + 0.46], { top: true });
    m.box(sized([x + s * 1.05, z], [0.05, 0.45]), [y, y + 0.9], { top: true });
  }
}

/** On some roofs with no office's plant, a terrace: a boarded deck, a pergola over a part of it, a planter of shrubs along its far side, close by a table and chairs. */
function terrace(roof: Roof): void {
  const { m, y, b, heavy, more, close, place } = roof,
    q = !heavy && b.style !== 'glass' && more() < 0.42 ? place(5 + more() * 3.5, 4.2 + more() * 2, more) : null;
  if (!q) {
    return;
  }
  const deck = y + 0.14,
    cut = q.x0 + (q.x1 - q.x0) * (more() < 0.5 ? 0.55 : 0.45),
    left = more() < 0.5,
    under = inset(left ? { ...q, x1: cut } : { ...q, x0: cut }, 0.3),
    [ox, oz] = midOf(left ? { ...q, x0: cut } : { ...q, x1: cut });
  m.set(0x4a_3a_2c, Kind.Plain).box(q, [y, deck]);
  onTop(m, [q, deck - 0.03], { c: 0x8f_74_55, g: Grille.Planks });
  pergola(roof, under, deck + 2.35);
  m.set(0x5e_45_32, Kind.Plain).box({ ...q, z1: q.z0 + 0.55 }, [deck, deck + 0.5]);
  m.set(0x3a_56_30, Kind.Plain).box(inset({ ...q, z1: q.z0 + 0.55 }, 0.06), [deck + 0.5, deck + 0.85], { top: true });
  if (close) {
    seats(m, [ox, deck, oz + 0.3]);
  }
}

/** A near roof's last fittings, each where the plant leaves room. */
export function fittings(roof: Roof): void {
  terrace(roof);
  pipes(roof);
  hatch(roof);
}
