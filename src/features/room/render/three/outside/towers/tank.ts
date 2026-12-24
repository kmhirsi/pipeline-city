// A water tank on a roof (`roof.ts` calls it after the bulkhead): the old city's mark. A round tank of cedar staves in steel hoops (the
// shader draws them, `shaderRoof.ts`) under a cone, high on a steel frame's four legs; near, the frame's ties, the riser under the tank
// and the ladder up its side. Most old buildings of brick and stone of six storeys and more keep one; a new roof has one rarely, of steel.
import { Color, ConeGeometry, CylinderGeometry } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { topOf } from '../plan';
import { Kind, sized, Wide } from './basics';
import { braces, ladder, marker } from './fittings';
import { Grille } from './grille';
import { midOf } from './roofing';
import type * as roofingTypes from './roofing';
import { lathe } from './skin';
import type { V3 } from './types';

type Roof = roofingTypes.Roof;

/** A tank's radius and height, its cone's height, its frame's height, and its legs' places from the middle (m). */
const R = 1.75,
  H = 3.3,
  CAP = 1.05,
  LEGS = 3.2,
  LEG = 1.25;
/** A tank's wall and its lid (both open: the lid, the wall and the deck close each other), centred on their own middles. */
const WALL = new CylinderGeometry(R, R, H, SEG.post, 1, true).toNonIndexed(),
  LID = new ConeGeometry(R + 0.16, CAP, SEG.post, 1, true).toNonIndexed();
const STEEL = 0x30_33_36,
  ROUND = 2 * Math.PI * R;
/** The staves' browns (weathered cedar, one redder, one greyer), a painted steel tank's grey, and the grey a cone's boards weather to. */
const CEDARS = [0x84_62_44, 0x70_56_40, 0x8e_6e_4e] as const,
  PAINTED = 0x8c_96_9c,
  WORN = 0x6c_66_5e;
/** The lowest roof whose building needs a tank: six storeys up, the mains' pressure ends there (m). */
const SIX = 18;

/** The frame's ties half way up its legs, the riser under the tank's middle, and the ladder up the tank's side toward the window. */
function fittings(roof: Roof, [x, z]: readonly [number, number]): void {
  const { m, y, close, more } = roof,
    mid = y + LEGS * 0.5;
  m.set(STEEL, Kind.Plain);
  for (const s of [-LEG, LEG]) {
    m.box(sized([x, z + s], [2 * LEG, 0.1]), [mid - 0.05, mid + 0.05], { top: true });
    m.box(sized([x + s, z], [0.1, 2 * LEG]), [mid - 0.05, mid + 0.05], { top: true });
    // (close by, the cross braces over the ties, under the deck's shade)
    if (close) {
      braces(
        m,
        [
          [x - LEG, z + s],
          [x + LEG, z + s],
        ],
        [mid + 0.05, y + LEGS - 0.22],
      );
      braces(
        m,
        [
          [x + s, z + LEG],
          [x + s, z - LEG],
        ],
        [mid + 0.05, y + LEGS - 0.22],
      );
    }
  }
  m.set(0x5d_62_66, Kind.Plain).box(sized([x, z], [0.24, 0.24]), [y, y + LEGS - 0.2]);
  ladder(m, [x + 0.5, z + R], [y + 0.4, y + LEGS + H]);
  // (a high tank's red lamp on its cone, on some)
  if (more() < 0.45) {
    marker(roof, [x, y + LEGS + H + CAP - 0.12, z]);
  }
}

/** The frame and its deck (its underside too: a far roof over the window's height shows it): near, four legs; far off, one dark stand. */
function frame({ m, y, fine }: Roof, [x, z]: readonly [number, number]): void {
  const deck = y + LEGS,
    half = R + 0.05,
    under = (px: number, pz: number): V3 => [px, deck - 0.22, pz];
  if (fine) {
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      // (a leg holds a pixel's width: the tank must not float)
      m.set(STEEL, Kind.Plain, { look: [x + sx * LEG, 0, z + sz * LEG, Wide.Across] }).box(
        sized([x + sx * LEG, z + sz * LEG], [0.2, 0.2]),
        [y, deck - 0.22],
      );
    }
  } else {
    m.set(STEEL, Kind.Plain).box(sized([x, z], [R * 1.2, R * 1.2]), [y, deck - 0.22]);
  }
  m.set(STEEL, Kind.Plain).box(sized([x, z], [2 * half, 2 * half]), [deck - 0.22, deck], { top: true });
  m.quad(
    [under(x - half, z - half), under(x + half, z - half), under(x + half, z + half), under(x - half, z + half)],
    [0, -1, 0],
    [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  );
}

/** How often a roof has a tank: most old roofs of six storeys and more, few others. The top roof under a tank crown (`watertank.ts`) has that one. */
function share({ old, y, b }: Roof): number {
  if (b.crown === 'tank' && y >= topOf(b)) {
    return 0;
  }
  if (!old) {
    return 0.05;
  }
  return y >= SIX ? 0.52 : 0.08;
}

/** A water tank on its frame: of cedar staves on an old roof, of painted steel on a new one. */
export function tank(roof: Roof): void {
  const { m, y, old, rand, fine, place } = roof;
  if (rand() >= share(roof)) {
    return;
  }
  const q = place(2 * R + 0.6, 2 * R + 0.6);
  if (!q) {
    return;
  }
  const at = midOf(q),
    [x, z] = at,
    wood = old ? (CEDARS[Math.floor(rand() * CEDARS.length)] ?? CEDARS[0]) : PAINTED,
    lid = new Color(wood).lerp(new Color(WORN), 0.55),
    deck = y + LEGS;
  frame(roof, at);
  if (fine) {
    fittings(roof, at);
    m.set(wood, Kind.Grille, { look: [ROUND, H, Grille.Staves, 0] }).shape(WALL, [x, deck + H / 2, z], [ROUND, H]);
    m.set(lid, Kind.Plain).shape(LID, [x, deck + H + CAP / 2, z]);
    return;
  }
  // far off its staves are under a pixel: eight plain sides in their mean colour
  m.set(new Color(wood).multiplyScalar(0.9), Kind.Plain);
  lathe(m, at, [[R, deck] as const, [R, deck + H] as const]);
  m.set(lid, Kind.Plain);
  lathe(m, at, [[R + 0.16, deck + H] as const, [0.05, deck + H + CAP] as const]);
}
