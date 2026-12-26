// The I/O shield's digital ports and audio jacks (shield.ts), at real size (23 units a mm): USB-A, USB-C, RJ45, HDMI, DP and the 3.5 mm jacks. A port
// stands in its housing's front (`shield.ts`), its mouth runs through the wall. A port's place is its mouth's middle, where the plugs aim.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { lowDetail } from '@/core/render/three/detail';
import { mat, own } from '@/core/render/three/materials';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import type * as pins from '../../layout/pins';
import { IO_HALF } from '../../layout/ioPorts';
import { wallPt } from '../casekit3d';
import { jackFace, jackLook } from '../rj45jack3d';
import type * as rj45jack3dTypes from '../rj45jack3d';
import { boxW, JACK, USB_TONGUE } from './common';
import type * as commonTypes from './common';
import { DEEP, rim, roundAt, sleeve, spanAt } from './shieldCtx';
import type * as shieldCtxTypes from './shieldCtx';

type Range = commonTypes.Range;
type Lamps = rj45jack3dTypes.JackLamps | null;
export type Draw = (sh: shieldCtxTypes.Shield, p: pins.IoPort) => Lamps;

/** A USB-A mouth is 12.5 x 5.1 mm, a USB-C one 8.4 x 2.6 mm. */
const USB_A = { y: 144, z: 59 },
  USB_C = { y: 97, z: 30 },
  JACK_R = 42;

/** A box from the shield's face: `x` from it, layout `y` and depth from a port's middle. */
const block =
  ({ g, x }: shieldCtxTypes.Shield, p: pins.IoPort) =>
  (at: { x: Range; y: Range; z: Range }, m: threeTypes.Material): void => {
    const z = BOARD_Z + p.z;
    g.add(
      boxW(
        {
          x: [x + at.x[0], x + at.x[1]],
          y: [-p.y - at.y[1], -p.y - at.y[0]],
          z: [z + at.z[0], z + at.z[1]],
        },
        m,
      ),
    );
  };

/** The square mouths, half their size and their corners' radius. */
const MOUTHS: Partial<Record<pins.IoPort['kind'], { y: number; z: number; r: number }>> = {
  usb: { ...USB_A, r: 6 },
  usbc: { ...USB_C, r: USB_C.z },
  rj45: { y: IO_HALF.rj45.y - 3, z: IO_HALF.rj45.z - 3, r: 0 },
  optical: { y: 76, z: 76, r: 0 },
};

/** The outline a port cuts in its housing's front. */
export function mouthOf(p: pins.IoPort): shieldCtxTypes.Outline {
  const square = MOUTHS[p.kind];
  return square ? spanAt(p, square, square.r) : roundAt(p, p.kind === 'din' ? 108 : JACK_R + 14);
}

/** The tongue's colour of a USB-A port: a working port's by the board, one for looks its own generation's. */
const GEN: Record<string, number> = { usb2: 0x16_17_1b, usb3: 0x2a_6f_dc, usb32: 0xc8_32_3c };

/** USB-A: the shell's lip round the mouth and its walls through the plate, the dark floor, the tongue in its lower half in the generation's colour with its contacts on it. */
const usbA: Draw = (sh, p) => {
  const inner = spanAt(p, USB_A, 6),
    tone = p.look === true ? GEN[p.tone ?? ''] : USB_TONGUE[sh.tier];
  sleeve(sh, { x: [-18, DEEP], outer: spanAt(p, { y: USB_A.y + 8, z: USB_A.z + 8 }, 10), inner }, sh.shell);
  block(sh, p)({ x: [DEEP - 6, DEEP], y: [-USB_A.y, USB_A.y], z: [-USB_A.z, USB_A.z] }, sh.hole);
  block(sh, p)({ x: [0, DEEP - 6], y: [-120, 120], z: [-46, -8] }, mat(tone ?? 0x2a_6f_dc, { roughness: 0.5 }));
  if (!lowDetail()) {
    for (const y of [-81, -27, 27, 81]) {
      block(sh, p)({ x: [6, 110], y: [y - 12, y + 12], z: [-9, -6] }, sh.gold);
    }
  }
  return null;
};

/** USB-C: its rounded shell, the dark floor, the thin tongue down its middle with the gold on both faces. */
const usbC: Draw = (sh, p) => {
  const outer = spanAt(p, { y: USB_C.y + 7, z: USB_C.z + 7 }, USB_C.z + 7);
  sleeve(sh, { x: [-18, DEEP], outer, inner: spanAt(p, USB_C, USB_C.z) }, sh.shell);
  block(sh, p)({ x: [100, 106], y: [-USB_C.y, USB_C.y], z: [-USB_C.z, USB_C.z] }, sh.hole);
  block(sh, p)({ x: [4, 100], y: [-74, 74], z: [-8, 8] }, mat(0x13_15_18, { roughness: 0.5 }));
  block(sh, p)({ x: [14, 60], y: [-64, 64], z: [-9, 9] }, sh.gold);
  return null;
};

/**
 * RJ45: the jack's face (rj45jack3d's `jackFace`, as the router's ports), built across the depth and turned a quarter so its width runs along the
 * board's edge: the latch notch toward the board, the two lights away from it.
 */
const rj45: Draw = (sh, p) => {
  const { y: w, z: h } = IO_HALF.rj45,
    look = jackLook(sh.shell),
    lamps = { link: own(look.link), act: own(look.act) },
    g = new Group();
  jackFace(g, { x: sh.x - 20, span: { y0: -h, y1: h, z0: -w, z1: w } }, { deep: 180, look, fine: !lowDetail() });
  g.rotation.x = Math.PI / 2;
  g.position.set(0, -p.y, BOARD_Z + p.z);
  sh.g.add(g);
  return lamps;
};

/** The keyed mouth of a video port, `half` each side of its middle: HDMI's two corners cut 1.4 mm on its inner side, DP's one. */
function keyedMouth(p: pins.IoPort, half: { y: number; z: number }): threeTypes.Vector2[] {
  const k = 32,
    [a, b] = [p.y - half.y, p.y + half.y],
    [c0, c1] = [BOARD_Z + p.z - half.z, BOARD_Z + p.z + half.z],
    top = [wallPt(a + k, c0), wallPt(a, c0 + k), wallPt(a, c1), wallPt(b, c1)];
  return p.kind === 'hdmi' ? [...top, wallPt(b, c0 + k), wallPt(b - k, c0)] : [...top, wallPt(b, c0)];
}

/** HDMI and DP: the shell and its keyed mouth sunk through the wall, its dark floor, the tongue out from it with the contacts along it. */
const video: Draw = (sh, p) => {
  const { y: h, z: d } = IO_HALF[p.kind],
    inner = keyedMouth(p, { y: h - 10, z: d - 10 }),
    tw = h * 0.68;
  rim(sh, spanAt(p, { y: h, z: d }));
  sleeve(sh, { x: [-18, -8], outer: spanAt(p, { y: h, z: d }, 8), inner }, sh.shell);
  sleeve(sh, { x: [-8, DEEP], outer: spanAt(p, { y: h - 5, z: d - 5 }), inner }, sh.shell);
  block(sh, p)({ x: [DEEP - 6, DEEP], y: [6 - h, h - 6], z: [6 - d, d - 6] }, sh.hole);
  block(sh, p)({ x: [16, DEEP - 6], y: [-tw, tw], z: [-14, 14] }, mat(0x13_15_18, { roughness: 0.5 }));
  block(sh, p)({ x: [22, 110], y: [12 - tw, tw - 12], z: [14, 16] }, sh.gold);
  return null;
};

/** An audio jack: the threaded collar in its colour, the dark bore and the contact spring in it. */
const audioJack: Draw = (sh, p) => {
  const bore = roundAt(p, JACK_R);
  sleeve(
    sh,
    { x: [-34, -12], outer: roundAt(p, 96), inner: bore },
    mat(JACK[p.tone === undefined || p.look !== true ? p.id : p.tone] ?? 0x99_99_99, { roughness: 0.45 }),
  );
  sleeve(sh, { x: [-12, 110], outer: roundAt(p, JACK_R + 12), inner: bore }, sh.plastic);
  block(sh, p)({ x: [104, 110], y: [-JACK_R, JACK_R], z: [-JACK_R, JACK_R] }, sh.hole);
  block(sh, p)({ x: [10, 60], y: [-9, 9], z: [-JACK_R, 8 - JACK_R] }, sh.shell);
  return null;
};

export const PORTS: Partial<Record<pins.IoPort['kind'], Draw>> = {
  usb: usbA,
  usbc: usbC,
  rj45,
  hdmi: video,
  dp: video,
  jack: audioJack,
};
