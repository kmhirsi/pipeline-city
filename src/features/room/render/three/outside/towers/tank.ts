// A water tank on a roof (`roof.ts` calls it among the plant): a round tank of staves in steel hoops (the shader draws them, `shaderRoof.ts`)
// under a cone, on a steel frame's four legs; near, the frame's ties, the riser under the tank and the ladder up its side.
import { ConeGeometry, CylinderGeometry } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { Kind, sized } from './basics';
import { Grille } from './grille';
import { midOf } from './roofing';
import type * as roofingTypes from './roofing';
import type { V3 } from './types';

type Roof = roofingTypes.Roof;

/** A tank's radius and height, its frame's height, and its legs' places from the middle (m). */
const R = 1.3,
  H = 2.6,
  LEGS = 1.7,
  LEG = 0.95;
/** A tank's wall and its lid (both open: the lid, the wall and the deck close each other), centred on their own middles. */
const WALL = new CylinderGeometry(R, R, H, SEG.post, 1, true).toNonIndexed(),
  LID = new ConeGeometry(R + 0.14, 0.62, SEG.post, 1, true).toNonIndexed();
const STEEL = 0x30_33_36,
  ROUND = 2 * Math.PI * R;

/** The frame's ties half way up its legs, the riser under the tank's middle, and the ladder up the tank's side toward the window. */
function fittings({ m, y }: Roof, [x, z]: readonly [number, number]): void {
  const mid = y + LEGS * 0.5;
  m.set(STEEL, Kind.Plain);
  for (const s of [-LEG, LEG]) {
    m.box(sized([x, z + s], [2 * LEG, 0.08]), [mid - 0.04, mid + 0.04], { top: true });
    m.box(sized([x + s, z], [0.08, 2 * LEG]), [mid - 0.04, mid + 0.04], { top: true });
  }
  m.set(0x5d_62_66, Kind.Plain).box(sized([x, z], [0.22, 0.22]), [y, y + LEGS - 0.2]);
  m.set(0x9d_a2_a8, Kind.Plain).box(sized([x + 0.5, z + R + 0.06], [0.42, 0.05]), [y + 0.4, y + LEGS + H], {
    top: true,
  });
}

/** Now and then a water tank on its frame: of cedar staves, or of painted steel. */
export function tank(roof: Roof): void {
  const { m, y, rand, fine, place } = roof;
  if (rand() >= 0.35) {
    return;
  }
  const q = place(2.8, 2.8);
  if (!q) {
    return;
  }
  const [x, z] = midOf(q),
    cedar = rand() < 0.5,
    deck = y + LEGS,
    under: V3 = [0, -1, 0];
  m.set(STEEL, Kind.Plain);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    m.box(sized([x + sx * LEG, z + sz * LEG], [0.16, 0.16]), [y, deck - 0.2]);
  }
  m.box(sized([x, z], [2.5, 2.5]), [deck - 0.2, deck], { top: true });
  // (the deck's underside: a far roof over the window's height shows it)
  m.quad(
    [
      [x - 1.25, deck - 0.2, z - 1.25],
      [x + 1.25, deck - 0.2, z - 1.25],
      [x + 1.25, deck - 0.2, z + 1.25],
      [x - 1.25, deck - 0.2, z + 1.25],
    ],
    under,
    [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  );
  if (fine) {
    fittings(roof, [x, z]);
  }
  m.set(cedar ? 0x7a_66_50 : 0x8c_96_9c, Kind.Grille, { look: [ROUND, H, Grille.Staves, 0] }).shape(
    WALL,
    [x, deck + H / 2, z],
    [ROUND, H],
  );
  m.set(cedar ? 0x4c_4f_52 : 0x7c_86_8c, Kind.Plain).shape(LID, [x, deck + H + 0.31, z]);
}
