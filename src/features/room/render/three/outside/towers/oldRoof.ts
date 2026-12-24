// What an old low roof of brick or stone keeps besides its tank (`roof.ts` places them after the plant): the chimneys on its party walls,
// each of the building's own brick under a pale cap; and on a roof now and then a timber deck with its planters. Each draws from the
// roof's stream in turn.
import { Color } from 'three';
import { inset, Kind, sized } from './basics';
import type * as roofingTypes from './roofing';

type Roof = roofingTypes.Roof;

/** The highest roof that has chimneys (m): a walk-up's or a tenement's, not a tower's. A chimney's least height (m): clear of the parapet's 1.1 m. */
const LOW = 34,
  STACK = 1.8;
/** A deck's boards, its planters' timber and their leaves. */
const BOARDS = [0x8f_74_55, 0x7a_66_52, 0x9a_82_62] as const,
  PLANTER = 0x5e_45_32,
  LEAVES = [0x3a_56_30, 0x45_60_36] as const;

/**
 * An old low roof's chimneys: one to three, each against a side wall's parapet (the party walls hold the flues), of the building's brick,
 * sooty, over the parapet's top, under a pale cap; near, the dark flues' mouths on the cap.
 */
export function chimneys({ m, r, y, d, b, old, rand, fine }: Roof): void {
  if (!old || y > LOW || rand() >= 0.75) {
    return;
  }
  const brick = new Color(b.frame).multiplyScalar(0.8),
    cap = new Color(b.frame).lerp(new Color(0xb8_b2_a6), 0.75);
  for (let i = 0, n = 1 + Math.floor(rand() * 2.6); i < n; i++) {
    const west = rand() < 0.5,
      wide = 0.6 + rand() * 0.3,
      long = 0.8 + rand() * 0.9,
      x = west ? r.x0 + 0.3 + wide / 2 : r.x1 - 0.3 - wide / 2,
      q = sized([x, r.z0 + 1.6 + rand() * (d - 3.2)], [wide, long]),
      top = y + STACK + rand() * 1.3;
    m.set(brick, Kind.Plain).box(q, [y, top]);
    m.set(cap, Kind.Plain).box(inset(q, -0.07), [top, top + 0.1], { top: true });
    if (fine) {
      m.set(0x1c_1b_1a, Kind.Plain).top(inset(q, 0.16), top + 0.11);
    }
  }
}

/** Now and then, on a roof with no office's plant, a timber deck; near, a planter along each of two sides, its leaves over it. */
export function deck({ m, y, b, heavy, rand, fine, place }: Roof): void {
  if (heavy || b.style === 'glass' || rand() >= 0.13) {
    return;
  }
  const q = place(4.5 + rand() * 3.5, 3.5 + rand() * 2.5),
    boards = BOARDS[Math.floor(rand() * BOARDS.length)] ?? BOARDS[0],
    leaves = LEAVES[Math.floor(rand() * LEAVES.length)] ?? LEAVES[0];
  if (!q) {
    return;
  }
  m.set(boards, Kind.Plain).box(q, [y, y + 0.22], { top: true });
  if (fine) {
    for (const p of [
      { ...q, z1: q.z0 + 0.6 },
      { ...q, x1: q.x0 + 0.6, z0: q.z0 + 0.9 },
    ]) {
      m.set(PLANTER, Kind.Plain).box(p, [y + 0.22, y + 0.72]);
      m.set(leaves, Kind.Plain).box(inset(p, 0.06), [y + 0.72, y + 1.05], { top: true });
    }
  }
}
