// A water tank over a roof (`crown.ts`), as an old tower of stone or brick keeps one: a round tank of cedar staves in steel hoops under a
// cone (the shader draws the staves, `shaderRoof.ts`), high on a steel frame by the stair's bulkhead, or on the bulkhead; some roofs have two.
import { ConeGeometry, CylinderGeometry } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { inset, Kind, sized, Wide } from './basics';
import { block, placed, tipOf, toward } from './crowning';
import type { Crowning, Tips } from './crowntypes';
import { Grille } from './grille';
import { PARAPET } from './roof';
import { midOf } from './roofing';
import { lathe } from './skin';
import type { UV, V3 } from './types';

/** The tanks' sizes: each one's radius and height (m). */
const SIZES = [
  [1.7, 3.4],
  [2, 4],
  [2.4, 4.6],
] as const;
/** Each size's wall and lid (both open: the lid, the wall and the deck close each other), centred on their own middles. */
const WALLS = SIZES.map(([r, high]) => new CylinderGeometry(r, r, high, SEG.post, 1, true).toNonIndexed()),
  LIDS = SIZES.map(([r]) => new ConeGeometry(r + 0.16, r * 0.5, SEG.post, 1, true).toNonIndexed());
const STEEL = 0x30_33_36,
  // (weathered cedar and the grey-brown its cone's boards go, as the roofs' own tanks are, `tank.ts`)
  CEDAR = 0x84_62_44,
  CEDAR_FAR = 0x76_58_3e,
  LID = 0x77_64_52;
const NO_UV: UV = [0, 0];
/** Past this (m) a low building's tank is not made, and past `FAR` no tank is. */
const NEAR = 1800,
  FAR = 3600;

/** A tank to build: the middle of its frame's foot, how high its legs are, and which size it is. */
interface Tank {
  at: V3;
  legs: number;
  size: number;
}

/** The frame under a tank's deck: four legs, and close by their ties; far off, one dark stand. */
function frame(c: Crowning, [x, y, z]: V3, [r, legs]: readonly [number, number]): void {
  const { m } = c,
    out = r * 0.7;
  if (!c.fine) {
    m.set(STEEL, Kind.Plain).box(sized([x, z], [r * 1.1, r * 1.1]), [y, y + legs]);
    return;
  }
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    m.set(STEEL, Kind.Plain, { look: [x + sx * out, 0, z + sz * out, Wide.Across] }).box(
      sized([x + sx * out, z + sz * out], [0.22, 0.22]),
      [y, y + legs],
    );
  }
  if (c.close) {
    m.set(STEEL, Kind.Plain);
    for (const s of [-out, out]) {
      m.box(sized([x, z + s], [2 * out, 0.1]), [y + legs * 0.5 - 0.05, y + legs * 0.5 + 0.05], { top: true });
      m.box(sized([x + s, z], [0.1, 2 * out]), [y + legs * 0.5 - 0.05, y + legs * 0.5 + 0.05], { top: true });
    }
    m.set(0x5d_62_66, Kind.Plain).box(sized([x, z], [0.3, 0.3]), [y, y + legs]);
  }
}

/** A tank on its frame: the deck (its underside too: a tower's is seen from below), the staves in their hoops, the cone. Its tip. */
function tankOn(c: Crowning, { at, legs, size }: Tank): V3 {
  const { m } = c,
    [x, y, z] = at,
    [r, high] = SIZES[size] ?? SIZES[0],
    deck = y + legs,
    round = 2 * Math.PI * r,
    half = r + 0.1,
    wall = WALLS[size],
    lid = LIDS[size],
    at3 = (px: number, pz: number): V3 => [px, deck - 0.25, pz];
  frame(c, at, [r, legs - 0.25]);
  m.set(STEEL, Kind.Plain).box(sized([x, z], [2 * half, 2 * half]), [deck - 0.25, deck], { top: true });
  m.quad(
    [at3(x - half, z - half), at3(x + half, z - half), at3(x + half, z + half), at3(x - half, z + half)],
    [0, -1, 0],
    [NO_UV, NO_UV, NO_UV, NO_UV],
  );
  if (c.fine && wall && lid) {
    m.set(CEDAR, Kind.Grille, { look: [round, high, Grille.Staves, 0] }).shape(
      wall,
      [x, deck + high / 2, z],
      [round, high],
    );
    m.set(LID, Kind.Plain).shape(lid, [x, deck + high + r * 0.25, z]);
    return [x, deck + high + r * 0.5, z];
  }
  // far off its staves are under a pixel: eight plain sides in their mean colour
  m.set(CEDAR_FAR, Kind.Plain);
  lathe(m, [x, z], [[r, deck] as const, [r, deck + high] as const]);
  m.set(LID, Kind.Plain);
  lathe(m, [x, z], [[r + 0.16, deck + high] as const, [0.05, deck + high + r * 0.5] as const]);
  return [x, deck + high + r * 0.5, z];
}

/**
 * A water tank on its frame by the stair's bulkhead, or on it (always, on a short roof); on some long roofs a second, smaller one across the
 * roof. Under the towers a roof has its own bulkhead and plant (`roof.ts`): the tank stands over them on high legs.
 */
export function tank(c: Crowning): Tips {
  const {
      b,
      top: { t, h, cx, cz },
      long,
      own,
    } = c,
    tall = h > 60,
    flip = own() < 0.5,
    side = own() < 0.5 ? 0.12 : 0.88,
    roof = inset(t, 1.5),
    bulk = placed(roof, [4.5 + own() * 2.5, 4 + own() * 1.5], [flip ? 0.06 : 0.94, side]),
    bh = 3.3 + own() * 1.4,
    onBulk = (own() < 0.3 || long < 17) && tall,
    size = Math.min(2, Math.floor(own() * 2.4 + (tall ? 0.6 : 0))),
    legs = tall ? 3.6 + own() * 2.6 : 4.2 + own() * 1.6,
    two = own() < 0.28 && long > 22,
    u = 0.3 + own() * 0.42,
    d = 2 * (SIZES[size]?.[0] ?? 2) + 0.4,
    [x, z] = midOf(onBulk ? bulk : placed(roof, [d, d], [flip ? u + 0.2 : 0.8 - u, side]));
  if (c.low || c.away >= FAR || (!tall && c.away >= NEAR)) {
    return tipOf(cx, h + PARAPET, cz);
  }
  if (tall) {
    block(c, [bulk, h, h + bh], toward(b, 0x9a_96_8e, 0.45));
  }
  const tip = tankOn(c, onBulk ? { at: [x, h + bh, z], legs: 1.5, size } : { at: [x, h, z], legs, size });
  if (two) {
    const [x2, z2] = midOf(placed(roof, [d, d], [flip ? u + 0.3 : 0.7 - u, 1 - side]));
    tankOn(c, { at: [x2, h, z2], legs: legs * 0.8, size: Math.max(0, size - 1) });
  }
  return { at: [tip], open: true };
}
