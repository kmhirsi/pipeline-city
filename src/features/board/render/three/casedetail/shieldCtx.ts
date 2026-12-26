// What the I/O shield's parts share (shield.ts): the plate as it is built, its materials, and the pieces a mouth is made of. A place on the shield is a
// layout `y` and a depth `z` (from BOARD_Z), as in the table (`layout/ioPorts.ts`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { goldMat, insulatorMat, nickelMat } from '@/core/render/three/cordmats';
import { SEG } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tag } from '@/core/render/three/pick';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { CASE } from '../../layout/layout';
import { IO_HALF, ioHousings, ioKnockouts, ioPlan } from '../../layout/ioPorts';
import type * as ioTypes from '../../layout/ioPorts';
import { wallPt, wallX } from '../casekit3d';
import type * as casekit3dTypes from '../casekit3d';
import { black, plateSpan, steel } from './common';
import type * as commonTypes from './common';

/** A connector of the table. */
export type Port = ioTypes.IoHousing['ports'][number];

/** An outline on the shield: a span (its corners rounded by `r`) or points. */
export type Outline = casekit3dTypes.Span | threeTypes.Vector2[];

/** The shield being built: its group, its place, its span, whether it is the loose stamped one, its materials, and the board it belongs to. */
export interface Shield {
  g: Group;
  x: number;
  s: casekit3dTypes.Span;
  stamped: boolean;
  plateM: threeTypes.MeshStandardMaterial;
  hole: threeTypes.Material;
  shell: threeTypes.MeshStandardMaterial;
  steel: threeTypes.MeshStandardMaterial;
  plastic: threeTypes.MeshStandardMaterial;
  gold: threeTypes.Material;
  tier: number;
  feat: ioTypes.IoFeatures;
  plan: Port[];
  housings: ioTypes.IoHousing[];
  /** The working ports this board lacks: a stamped shield has their knockouts. */
  blanks: Port[];
}

/** How deep a mouth is seen, behind the plate: to the rear wall's inner face, where the connector's housing starts. */
export const DEEP = 160;

/** The span `y` and `z` each side of a place. */
export const spanAt = (at: { y: number; z: number }, half: { y: number; z: number }, r = 0): casekit3dTypes.Span => ({
  y0: at.y - half.y,
  y1: at.y + half.y,
  z0: BOARD_Z + at.z - half.z,
  z1: BOARD_Z + at.z + half.z,
  r,
});

/** A circle round a place. */
export const roundAt = ({ y, z }: { y: number; z: number }, r: number): threeTypes.Vector2[] =>
  Array.from({ length: SEG.disc }, (_, k) => {
    const a = (k / SEG.disc) * Math.PI * 2;
    return wallPt(y + Math.sin(a) * r, BOARD_Z + z + Math.cos(a) * r);
  });

/** The plate with nothing on it, open behind each housing and each video port: their mouths run on through the wall into the connector. */
export function newShield(feat: ioTypes.IoFeatures, tier: number): Shield {
  const g = tag(new Group(), 'io'),
    { x } = CASE,
    s = plateSpan(),
    stamped = tier <= 1,
    plan = ioPlan(feat, tier),
    housings = ioHousings(plan);
  // (stamped sheet is smooth satin steel, not brushed)
  const plateM = stamped
    ? mat(0xb9_ba_bf, { metalness: 0.65, roughness: 0.46 })
    : mat(0x13_15_18, { metalness: 0.35, roughness: 0.5 });
  const open = [
    ...housings.map(({ y, h, z0, z1 }) => spanAt({ y, z: (z0 + z1) / 2 }, { y: h - 3, z: (z1 - z0) / 2 - 3 })),
    ...plan
      .filter((p) => p.kind === 'hdmi' || p.kind === 'dp')
      .map((p) => spanAt(p, { y: IO_HALF[p.kind].y - 4, z: IO_HALF[p.kind].z - 4 })),
  ];
  g.add(wallX(x - 8, x, s, open, plateM));
  return {
    g,
    x,
    s,
    stamped,
    plateM,
    hole: black(),
    shell: nickelMat(),
    steel: steel(),
    plastic: insulatorMat(),
    gold: goldMat(),
    tier,
    feat,
    plan,
    housings,
    blanks: stamped ? ioKnockouts(feat) : [],
  };
}

/** A sleeve along x from `x[0]` to `x[1]` (both from the shield's face): the outline `outer` less `inner`. */
export function sleeve(
  { g, x }: Shield,
  at: { x: commonTypes.Range; outer: Outline; inner?: Outline },
  m: threeTypes.Material,
): threeTypes.Mesh {
  const o = wallX(x + at.x[0], x + at.x[1], at.outer, at.inner ? [at.inner] : [], m);
  g.add(o);
  return o;
}

/** An embossed rim round an opening on the stamped plate. */
export function rim(sh: Shield, at: casekit3dTypes.Span): void {
  if (sh.stamped) {
    const outer = { ...at, y0: at.y0 - 7, y1: at.y1 + 7, z0: at.z0 - 14, z1: at.z1 + 14 };
    const inner = { ...at, y0: at.y0 + 3, y1: at.y1 - 3, z0: at.z0 + 3, z1: at.z1 - 3 };
    sleeve(sh, { x: [-12, -7], outer, inner }, sh.plateM);
  }
}
