// The I/O shield's connectors for looks only (shield.ts), at real size: PS/2, VGA and serial, the optical out, the Wi-Fi posts, the flush buttons, and
// a stamped shield's knockouts.
import type * as threeTypes from 'three';
import { lowDetail } from '@/core/render/three/detail';
import { SEG } from '@/core/render/three/geometry';
import { mat, NYLON } from '@/core/render/three/materials';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { IO_HALF } from '../../layout/ioPorts';
import { wallPt } from '../casekit3d';
import { boxW, drumX } from './common';
import { roundAt, sleeve, spanAt } from './shieldCtx';
import type * as shieldCtxTypes from './shieldCtx';
import type { Draw } from './shieldPorts';

type Shield = shieldCtxTypes.Shield;
type Port = shieldCtxTypes.Port;

/** The legacy ports' colours (PC 99): the PS/2 keyboard and mouse, serial, VGA. */
const TONE: Record<string, number> = { kb: 0x7a_4f_b0, mouse: 0x4c_af_50, serial: 0x13_a3_a3, vga: 0x23_50_b4 };
const plasticOf = (tone: string | undefined): threeTypes.Material =>
  mat(TONE[tone ?? ''] ?? 0x99_99_99, { roughness: 0.5 });

/** A disc or a post on the shield, `y` and `z` off a port's middle, its face `x` ahead of the shield. */
const drum =
  ({ g, x }: Shield, p: Port) =>
  (at: { y?: number; z?: number; x: number; r: number; len: number; sides?: number }, m: threeTypes.Material): void => {
    const o = { x: x + at.x + at.len / 2, y: -(p.y + (at.y ?? 0)), z: BOARD_Z + p.z + (at.z ?? 0) };
    g.add(drumX(o, { r: at.r, len: at.len, sides: at.sides ?? SEG.disc }, m));
  };

/** Half a ring round a place, on its north (`-1`) or south side: a combo port's collar has a colour a half. */
const halfRing = (p: Port, side: 1 | -1): threeTypes.Vector2[] => {
  const n = 12,
    arc = (r: number, k: number) => {
      const a = (k / n) * Math.PI;
      return wallPt(p.y + side * Math.sin(a) * r, BOARD_Z + p.z + Math.cos(a) * r);
    };
  const steps = Array.from({ length: n + 1 }, (_, k) => k);
  return [...steps.map((k) => arc(146, k)), ...steps.toReversed().map((k) => arc(100, k))];
};

/** The six contacts of a PS/2 port, `[along the edge, over the board]` from its middle. */
const DIN = [
  [-62, 20],
  [62, 20],
  [-62, -28],
  [62, -28],
  [-24, -66],
  [24, -66],
] as const;

/** PS/2: the collar in its colour (a combo port's half each), the dark face sunk in it with its six holes and its key. */
const din: Draw = (sh, p) => {
  if (p.tone === 'combo') {
    sleeve(sh, { x: [-22, -12], outer: halfRing(p, -1) }, plasticOf('kb'));
    sleeve(sh, { x: [-22, -12], outer: halfRing(p, 1) }, plasticOf('mouse'));
  } else {
    sleeve(sh, { x: [-22, -12], outer: roundAt(p, 146), inner: roundAt(p, 100) }, plasticOf(p.tone));
  }
  drum(sh, p)({ x: 44, r: 110, len: 10 }, mat(0x2a_2d_32, { roughness: 0.6 }));
  if (!lowDetail()) {
    for (const [y, z] of DIN) {
      drum(sh, p)({ x: 42, y, z, r: 13, len: 4, sides: SEG.smallDisc }, sh.hole);
    }
    const z = BOARD_Z + p.z;
    sh.g.add(boxW({ x: [sh.x + 40, sh.x + 46], y: [-p.y - 22, -p.y + 22], z: [z + 40, z + 76] }, sh.hole));
  }
  return null;
};

/** The D of a D-sub's shell, grown by `e`: 17 x 8.4 mm, its long side away from the board. */
const dShape = (p: Port, e: number): threeTypes.Vector2[] => {
  const z0 = BOARD_Z + p.z - 90 - e,
    z1 = BOARD_Z + p.z + 90 + e,
    [wide, slim] = [194 + e, 164 + e];
  return [
    wallPt(p.y - slim, z0),
    wallPt(p.y - wide, z1 - 14),
    wallPt(p.y - wide + 14, z1),
    wallPt(p.y + wide - 14, z1),
    wallPt(p.y + wide, z1 - 14),
    wallPt(p.y + slim, z0),
  ];
};

/** A D-sub's contacts by rows: a VGA port's fifteen holes, a serial port's nine pins. */
const rowsOf = (vga: boolean): [number, number][] =>
  (vga ? [5, 5, 5] : [5, 4]).flatMap((n, row, all) =>
    Array.from({ length: n }, (_, k): [number, number] => [
      (k - (n - 1) / 2) * (vga ? 53 : 62) + (vga && row === 1 ? 26 : 0),
      ((all.length - 1) / 2 - row) * (vga ? 46 : 65),
    ]),
  );

/** VGA (blue, a socket) and serial (teal, a plug with its pins): the flange with its two hex posts, the D-shaped shell standing out of it, the coloured insert in it. */
const dsub: Draw = (sh, p) => {
  const vga = p.tone === 'vga',
    face = vga ? -92 : -16;
  sleeve(sh, { x: [-16, -6], outer: spanAt(p, IO_HALF.dsub, 24) }, sh.steel);
  sleeve(sh, { x: [-128, -14], outer: dShape(p, 9), inner: dShape(p, 0) }, sh.shell);
  sleeve(sh, { x: [face, -13], outer: dShape(p, -2) }, plasticOf(p.tone));
  for (const y of [-287, 287]) {
    drum(sh, p)({ x: -92, y, r: 56, len: 78, sides: SEG.hexNut }, sh.shell);
    drum(sh, p)({ x: -94, y, r: 30, len: 4, sides: SEG.post }, sh.hole);
  }
  if (!lowDetail()) {
    for (const [y, z] of rowsOf(vga)) {
      const pin = vga ? { x: face - 2, r: 13, len: 4 } : { x: -106, r: 11, len: 92 };
      drum(sh, p)({ ...pin, y, z, sides: SEG.smallDisc }, vga ? sh.hole : sh.gold);
    }
  }
  return null;
};

/** The optical out: a square black housing, its spring door sunk in the mouth. */
const optical: Draw = (sh, p) => {
  sleeve(
    sh,
    { x: [-26, -12], outer: spanAt(p, IO_HALF.optical, 14), inner: spanAt(p, { y: 76, z: 76 }, 10) },
    mat(0x1d_1e_22, { roughness: 0.5 }),
  );
  sleeve(sh, { x: [0, 8], outer: spanAt(p, { y: 78, z: 78 }) }, mat(0x2a_2d_32, { roughness: 0.6 }));
  sleeve(sh, { x: [-5, 0], outer: spanAt(p, { y: 52, z: 58 }, 8) }, mat(0x4e_53_60, { roughness: 0.6 }));
  return null;
};

/** A Wi-Fi antenna's SMA post: the hex nut on the plate, the threaded barrel, the white insulator and the centre socket at its mouth. */
const post: Draw = (sh, p) => {
  drum(sh, p)({ x: -52, r: 100, len: 44, sides: SEG.hexNut }, sh.shell);
  drum(sh, p)({ x: -200, r: 64, len: 150 }, sh.gold);
  drum(sh, p)({ x: -202, r: 46, len: 4 }, mat(NYLON, { roughness: 0.6 }));
  drum(sh, p)({ x: -204, r: 14, len: 4, sides: SEG.smallDisc }, sh.gold);
  if (!lowDetail()) {
    for (let k = 0; k < 7; k++) {
      drum(sh, p)({ x: -186 + k * 19, r: 73, len: 9 }, sh.gold);
    }
  }
  return null;
};

/** A push button flush in the plate, in its ring: the BIOS one grey, the clear one red. */
const button: Draw = (sh, p) => {
  sleeve(
    sh,
    { x: [-13, -7], outer: roundAt(p, 58), inner: roundAt(p, 46) },
    mat(p.tone === 'clr' ? 0xc8_32_3c : 0x95_9a_a3, { roughness: 0.45 }),
  );
  drum(sh, p)({ x: -12, r: 40, len: 6 }, mat(0x2a_2d_32, { roughness: 0.5 }));
  return null;
};

/** A knockout of the stamped plate: the cut round a port this board lacks, or round an antenna's hole, and the tabs that still hold the slug. */
export const knockout: Draw = (sh, p) => {
  const half = p.tone === 'dsub' ? { y: 300, z: 110 } : IO_HALF[p.kind],
    round = p.kind === 'blank' && p.tone !== 'dsub';
  const at = (e: number): shieldCtxTypes.Outline =>
    round ? roundAt(p, half.y + e) : spanAt(p, { y: half.y + e, z: half.z + e }, 16);
  sleeve(sh, { x: [-9, -7], outer: at(0), inner: at(-9) }, sh.hole);
  sleeve(sh, { x: [-12, -7], outer: at(-30), inner: at(-38) }, sh.plateM);
  const z = BOARD_Z + p.z;
  for (const s of [-1, 1]) {
    const y = -p.y + s * (half.y - 5);
    sh.g.add(boxW({ x: [sh.x - 10, sh.x - 6], y: [y - 12, y + 12], z: [z - 18, z + 18] }, sh.plateM));
  }
  return null;
};

export const LOOKS: Partial<Record<Port['kind'], Draw>> = {
  din,
  dsub,
  optical,
  sma: post,
  button,
  blank: knockout,
};
