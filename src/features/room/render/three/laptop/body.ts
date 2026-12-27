// The laptop's body (`laptop.ts`): the base with its key well and trackpad, its feet and ports, the hinge's barrel, and the lid with its glass. All of it
// is built where it stands, in the laptop's frame, so the whole body merges into one draw.
import { CylinderGeometry, Matrix4, Mesh } from 'three';
import type * as threeTypes from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { byDetail } from '@/core/render/three/detail';
import { SEG, place } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { MM } from '../propUnits';
import { laptopKeys } from './keys';
import { BODY, HINGE, KEY_TOP, LEAN, LID, PAD, PORT, WELL, onLid } from './plan';
import { outline, stack, well } from './rings';
import type * as ringTypes from './rings';

/** How far its baked occlusion looks (room units). */
export const AO_REACH = 25 * MM;
/** Faces that meet at less than this (rad) shade as one round face; a chamfer keeps its edges. */
const CREASE = 0.5;

/** The violet of its two accent keys: darker and bluer than the desk keyboard's, for the warm desk lamp shines straight on them and turns a violet pink. */
const ACCENT = 0x38_38_9c;

/**
 * The laptop's stuffs: bead-blasted aluminium, its smoother trackpad, black plastics, glass, a port's shell. (The aluminium is grey, with
 * little metal in it: the desk lamp, which has no shadow at Low, would burn the deck out to white.)
 */
const stuffs = () => ({
  shell: mat(0x78_7d_86, { roughness: 0.42, metalness: 0.15 }),
  pad: mat(0x78_7d_86, { roughness: 0.32, metalness: 0.15 }),
  key: mat(0x1d_1e_22, { roughness: 0.6 }),
  accent: mat(ACCENT, { roughness: 0.6 }),
  black: mat(0x13_15_18, { roughness: 0.55 }),
  dark: mat(0x05_06_08, { roughness: 0.8 }),
  glass: mat(0x05_06_08, { roughness: 0.16 }),
  nickel: mat(0xb9_ba_bf, { roughness: 0.3, metalness: 0.8 }),
});
type Stuffs = ReturnType<typeof stuffs>;

/** A piece: millimetres in, a mesh in room units out, its rounds shaded smooth, with a position and a normal alone (so that all pieces merge). */
export function piece(g: threeTypes.BufferGeometry, m: threeTypes.Material, at?: Matrix4): Mesh {
  const raw = g.index ? g.toNonIndexed() : g;
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  if (at) {
    raw.applyMatrix4(at);
  }
  raw.scale(MM, MM, MM);
  return place(new Mesh(toCreasedNormals(raw, CREASE), m));
}

/** The steps of a body's corner. */
const round = (): number => byDetail(SEG.cornerSoft, SEG.cornerTight);

/** The outlines of the base, from its flat belly up: an upright side, a fine chamfer round the deck, the finger's scoop in the front edge. */
const BASE_RINGS = [
  { y: BODY.foot, inset: 20, scoop: 0 },
  { y: 2.1, inset: 11, scoop: 0 },
  { y: 3.4, inset: 5.2, scoop: 0 },
  { y: 5, inset: 1.6, scoop: 0 },
  { y: 6.6, inset: 0, scoop: 0 },
  { y: 8, inset: 0, scoop: 0.9 },
  { y: 9.6, inset: 0, scoop: 2.1 },
  { y: BODY.deck - 0.8, inset: 0, scoop: 3.2 },
  { y: BODY.deck, inset: 0.8, scoop: 3.2 },
];

/** The base, the key well and the trackpad in its cut (a hair's gap round it, its top a hair under the deck). */
function base(s: Stuffs): Mesh[] {
  const seg = round(),
    pad: ringTypes.Plate = { w: PAD.w, d: PAD.d, r: PAD.r, z: PAD.z },
    padHole = outline(pad, { y: 0 }, seg),
    keyHole = outline({ w: WELL.w, d: WELL.d, r: 3, z: WELL.z }, { y: 0 }, seg);
  const shell = stack({ w: BODY.w, d: BODY.d, r: BODY.r }, BASE_RINGS, {
    seg,
    holes: [keyHole, padHole],
    under: true,
  });
  const keyWell = well(keyHole, BODY.deck, WELL.h),
    padWell = well(padHole, BODY.deck, 1),
    top = BODY.deck - 0.15;
  const plate = stack(
    { ...pad, w: PAD.w - 1, d: PAD.d - 1, r: PAD.r - 0.5 },
    [{ y: top - 0.8 }, { y: top - 0.2 }, { y: top, inset: 0.2 }],
    { seg },
  );
  return [
    piece(shell, s.shell),
    piece(keyWell.wall, s.shell),
    piece(keyWell.floor, s.black),
    piece(padWell.wall, s.shell),
    piece(padWell.floor, s.dark),
    piece(plate, s.pad),
  ];
}

/** Four round rubber feet. */
const feet = (s: Stuffs): Mesh[] =>
  [-1, 1].flatMap((x) =>
    [-1, 1].map((z) =>
      piece(
        new CylinderGeometry(6, 5.6, BODY.foot, SEG.part),
        s.black,
        new Matrix4().makeTranslation(x * 122, BODY.foot / 2, z * 76),
      ),
    ),
  );

/** The caps: low, flat, their edges broken, in a well a little deeper than they are high. */
function caps(s: Stuffs): Mesh[] {
  const low = { y: BODY.deck - WELL.h + 0.3 },
    top = BODY.deck + KEY_TOP,
    rings = byDetail([low, { y: top - 0.3 }, { y: top, inset: 0.35 }], [low, { y: top, inset: 0.2 }]),
    seg = byDetail(SEG.cornerCoarse, 1);
  return laptopKeys().map(({ x, z, w, d, accent }) =>
    piece(stack({ w, d, r: 1.7, x, z }, rings, { seg }), accent ? s.accent : s.key),
  );
}

/** A mouth in a side of the body: its side (-1 west), its middle along the side, its width and height, and whether a metal shell lines it. */
interface Mouth {
  side: -1 | 1;
  z: number;
  w: number;
  h: number;
  shell: boolean;
}
/** West: two USB-C. East: the USB-C that takes the charger, the headphones' jack, the slots of the fan's intake. */
const MOUTHS: readonly Mouth[] = [
  { side: -1, z: PORT.z, w: 9, h: 3.3, shell: true },
  { side: -1, z: PORT.z + 16, w: 9.2, h: 3.4, shell: true },
  { side: 1, z: PORT.z, w: 9.2, h: 3.4, shell: true },
  { side: 1, z: PORT.z + 14, w: 3.5, h: 3.5, shell: true },
  ...Array.from({ length: 9 }, (_, i): Mouth => ({ side: 1, z: -48 + i * 3.4, w: 1.5, h: 3.4, shell: false })),
];

/** The frame of a thing on a side of the body, `z` along it: up is out of the side, its depth runs along it. */
export const sideways = (side: -1 | 1, z: number): Matrix4 =>
  new Matrix4()
    .makeTranslation((side * BODY.w) / 2, PORT.y, z)
    .multiply(new Matrix4().makeRotationZ((-side * Math.PI) / 2));

/** A mouth as a thin plate on its side: a metal lip round a black hole. */
function mouth(p: Mouth, s: Stuffs): Mesh[] {
  const seg = byDetail(SEG.cornerTight, SEG.cornerCoarse),
    plate = (grow: number, out: number): threeTypes.BufferGeometry =>
      stack({ w: p.h + 2 * grow, d: p.w + 2 * grow, r: p.h / 2 + grow }, [{ y: 0 }, { y: out }], { seg });
  const at = sideways(p.side, p.z);
  const hole = piece(plate(0, p.shell ? 0.12 : 0.06), s.dark, at);
  return p.shell ? [piece(plate(0.35, 0.06), s.nickel, at), hole] : [hole];
}

/** The hinge: one black barrel along the deck's back, a metal ring at each end. */
function hinge(s: Stuffs): Mesh[] {
  const sides = byDetail(SEG.drum, SEG.post),
    drum = (x: number, r: number, w: number): threeTypes.BufferGeometry =>
      new CylinderGeometry(r, r, w, sides).applyMatrix4(
        new Matrix4().makeTranslation(x, HINGE.y, HINGE.z).multiply(new Matrix4().makeRotationZ(Math.PI / 2)),
      );
  const end = (HINGE.w + 3) / 2;
  return [
    piece(drum(0, HINGE.r, HINGE.w), s.black),
    piece(drum(-end, HINGE.r + 0.15, 3), s.shell),
    piece(drum(end, HINGE.r + 0.15, 3), s.shell),
  ];
}

/** The lid's frame: a stack's height is the way out of the lid's face, its front edge the lid's foot. */
function lidFrame(): Matrix4 {
  const [x, y, z] = onLid(0, LID.foot + LID.h / 2, 0);
  return new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationX(Math.PI / 2 - LEAN));
}

/** The outlines of the lid's shell, from its round back to the fine chamfer round the glass. */
const LID_RINGS = [
  { y: LID.front - LID.t, inset: 3.2 },
  { y: LID.front - LID.t + 0.45, inset: 1.2 },
  { y: LID.front - LID.t + 1.4, inset: 0.2 },
  { y: LID.front - 2, inset: 0 },
  { y: LID.front - 0.4, inset: 0 },
  { y: LID.front, inset: 0.4 },
];

/** The lid: a thin shell, the glass from edge to edge in it, the camera over the picture. */
function lid(s: Stuffs): Mesh[] {
  const seg = round(),
    at = lidFrame(),
    { front } = LID;
  const shell = stack({ w: LID.w, d: LID.h, r: LID.r }, LID_RINGS, { seg, under: true }),
    glass = stack(
      { w: LID.w - 2 * LID.rim, d: LID.h - 2 * LID.rim, r: LID.r - LID.rim },
      [{ y: front }, { y: front + 0.2 }, { y: front + 0.3, inset: 0.15 }],
      { seg },
    ),
    lens = new CylinderGeometry(1.5, 1.5, 0.05, SEG.disc);
  return [
    piece(shell, s.shell, at),
    piece(glass, s.glass, at),
    piece(
      lens,
      s.black,
      new Matrix4().copy(at).multiply(new Matrix4().makeTranslation(0, front + 0.32, 4.8 - LID.h / 2)),
    ),
  ];
}

/** The whole body's pieces. */
export function laptopBody(): Mesh[] {
  const s = stuffs();
  return [...base(s), ...feet(s), ...caps(s), ...MOUTHS.flatMap((m) => mouth(m, s)), ...hinge(s), ...lid(s)];
}
