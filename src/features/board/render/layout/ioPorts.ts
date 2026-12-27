// The rear I/O of every board tier, in one table: each connector's place on the shield in two dimensions, its real size and whether the game uses it.
// `y` runs along the board's edge (layout y), `z` is the height over the board (from BOARD_Z), both at the mouth's centre, 23 units a mm. The shield,
// its connectors, the plugs, the USB key, the picks, the 2D art and the traces all read it. Pure data.
import { formOf } from '../../sim/specs';
import type { IoPort } from './pins';

/** West edge of the rear I/O block: flush with the case's rear panel (the wall's outer face), see layout.ts. The board's west edge is 210 east of it. */
export const IO_X = -2810;

/** What a board's rear connectors are fitted with (the board tier's features). */
export interface IoFeatures {
  ethernetMbps: number;
  usbPorts: number;
  displayPorts: number;
}

/**
 * The columns along the board's edge, north to south, their housings a millimetre apart. On every tier the working ports keep to the same columns:
 * LAN over a USB pair, HDMI over DP, the USB stack, the audio jacks. A tier's own set fills the others.
 */
const COL = {
  corner: -1907,
  lan: -1546,
  video: -1150,
  wide: -561,
  usbA: -748,
  usbB: -374,
  usb: 0,
  audio: 314,
  end: 582,
} as const;

/** The heights of four USB-A ports in one stack: a real stack's 8.3 mm pitch. */
const STACK = [110, 300, 490, 680] as const;
/** The heights of three audio jacks in one block. */
const JACKS = { low: 155, mid: 405, top: 655 } as const;
/** The upper connector of a column that has a pair of USB ports under it, or another D-sub. */
const OVER = { rj45: 518, din: 545, usbc: 490, dsub: 490 } as const;

/**
 * The ports the game uses, whatever the tier; a tier fits the first of each kind (`fitted`). `h` is the housing's width along the edge, `pad` how far
 * from its middle the port's own copper lands (the ports of a stack share the housing's row of pads).
 */
export const IO_PORTS: IoPort[] = [
  { id: 'line-out', kind: 'jack', x: IO_X + 30, y: COL.audio, z: JACKS.mid, w: 200, h: 264, pad: -78, tone: 'st' },
  { id: 'line-in', kind: 'jack', x: IO_X + 30, y: COL.audio, z: JACKS.top, w: 200, h: 264, pad: 0, tone: 'br' },
  { id: 'mic', kind: 'jack', x: IO_X + 30, y: COL.audio, z: JACKS.low, w: 200, h: 264, pad: 78, tone: 'ld' },
  { id: 'eth', kind: 'rj45', x: IO_X + 10, y: COL.lan, z: OVER.rj45, w: 170, h: 368 },
  { id: 'hdmi', kind: 'hdmi', x: IO_X, y: COL.video, z: 430, w: 240, h: 350, pad: -60 },
  { id: 'dp', kind: 'dp', x: IO_X, y: COL.video, z: 150, w: 240, h: 392, pad: 60 },
  // (the first port, the key's, is the second of the stack, so a key clears the board's edge and the case)
  ...[STACK[1], STACK[0], STACK[2], STACK[3]].map((z, i): IoPort => ({
    id: `usb${i}`,
    kind: 'usb',
    x: IO_X + 18,
    y: COL.usb,
    z,
    w: 290,
    h: 336,
    pad: (i - 1.5) * 52,
    tone: 'alu',
  })),
];

/** Half the size of a connector as the shield shows it (its shell, or its flange), along the edge (`y`) and over the board (`z`). */
export const IO_HALF: Record<IoPort['kind'], { y: number; z: number }> = {
  jack: { y: 132, z: 125 },
  rj45: { y: 158, z: 122 },
  hdmi: { y: 175, z: 69 },
  dp: { y: 196, z: 71 },
  usb: { y: 152, z: 67 },
  usbc: { y: 103, z: 38 },
  din: { y: 161, z: 155 },
  dsub: { y: 354, z: 144 },
  optical: { y: 112, z: 112 },
  sma: { y: 92, z: 92 },
  button: { y: 58, z: 58 },
  blank: { y: 92, z: 92 },
};
/** Half the width along the edge of the housing a connector stands in with those above and under it; the others stand alone. */
const IO_HOUSE: Partial<Record<IoPort['kind'], number>> = {
  jack: 132,
  optical: 132,
  usb: 168,
  usbc: 168,
  rj45: 184,
  din: 161,
};

/** A connector for looks only, at `[y, z]`: no copper, no hover, no plug, no warning. */
const looks = (kind: IoPort['kind'], [y, z]: readonly [number, number], tone?: string): IoPort => ({
  id: `look-${kind}${y}-${z}`,
  kind,
  x: IO_X + 18,
  y,
  z,
  w: 290,
  h: 2 * (IO_HOUSE[kind] ?? IO_HALF[kind].y),
  look: true,
  ...(tone === undefined ? {} : { tone }),
});
/** `n` USB-A ports up from the board, their tongues in the generation `gen`. */
const stack = (y: number, n: number, gen: string): IoPort[] => STACK.slice(0, n).map((z) => looks('usb', [y, z], gen));
/** The surround jacks over the optical out, south of the audio jacks. */
const surround = (): IoPort[] => [
  looks('optical', [COL.end, JACKS.low]),
  looks('jack', [COL.end, JACKS.mid], 'rear'),
  looks('jack', [COL.end, JACKS.top], 'side'),
];
/** The round holes for a Wi-Fi card's antennas, still closed. */
const punched = (): IoPort[] => [looks('blank', [COL.end, 300]), looks('blank', [COL.end, 640])];
/** The two Wi-Fi posts. */
const posts = (): IoPort[] => [looks('sma', [COL.corner, 460]), looks('sma', [COL.corner, 850])];

/**
 * What each tier carries besides (look only), as its market's boards do. Starter: the two PS/2 ports, a USB 2 pair where a dearer board has its LAN,
 * VGA under a serial port. Basic: a PS/2 combo port over a USB pair, a USB pair under the LAN jack, VGA. Mainstream: Wi-Fi posts, a BIOS button, a
 * USB-C over a pair, a USB 2 stack, the surround jacks with the optical out. Enthusiast: a clear button besides, a full stack and two USB-C.
 */
const IO_LOOKS: readonly IoPort[][] = [
  [
    looks('din', [COL.corner, 185], 'kb'),
    looks('din', [COL.corner, 505], 'mouse'),
    ...stack(COL.lan, 2, 'usb2'),
    looks('dsub', [COL.wide, 175], 'vga'),
    looks('dsub', [COL.wide, OVER.dsub], 'serial'),
    looks('usb', [COL.usb, STACK[0]], 'usb2'),
    ...punched(),
  ],
  [
    ...stack(COL.corner, 2, 'usb2'),
    looks('din', [COL.corner, OVER.din], 'combo'),
    ...stack(COL.lan, 2, 'usb2'),
    looks('dsub', [COL.wide, 175], 'vga'),
    looks('blank', [COL.wide, OVER.dsub], 'dsub'),
    ...punched(),
  ],
  [
    looks('button', [COL.corner, 150], 'bios'),
    ...posts(),
    ...stack(COL.lan, 2, 'usb3'),
    ...stack(COL.usbA, 2, 'usb3'),
    looks('usbc', [COL.usbA, OVER.usbc]),
    ...stack(COL.usbB, 4, 'usb2'),
    looks('usb', [COL.usb, STACK[3]], 'usb3'),
    ...surround(),
  ],
  [
    looks('button', [COL.corner - 78, 150], 'bios'),
    looks('button', [COL.corner + 78, 150], 'clr'),
    ...posts(),
    ...stack(COL.lan, 2, 'usb32'),
    ...stack(COL.usbA, 4, 'usb32'),
    ...stack(COL.usbB, 2, 'usb32'),
    looks('usbc', [COL.usbB, OVER.usbc]),
    looks('usbc', [COL.usbB, 640]),
    ...surround(),
  ],
];

/** Whether the board fits this rear port: a tier fits the first of each kind its features ask for. */
export function fitted(p: IoPort, f: IoFeatures): boolean {
  if (p.look === true) {
    return true;
  }
  if (p.kind === 'rj45') {
    return f.ethernetMbps > 0;
  }
  if (p.kind === 'dp') {
    return f.displayPorts >= 2;
  }
  return p.kind !== 'usb' || Number(p.id.slice(3)) < f.usbPorts;
}

/** Every connector on the shield of this tier: the working ports its features fit, then its own set. A place taken by a working port has no other. */
export function ioPlan(feat: IoFeatures, tier: number): IoPort[] {
  const live = IO_PORTS.filter((p) => fitted(p, feat)),
    free = (q: IoPort): boolean => !live.some((p) => p.y === q.y && p.z === q.z);
  return [...live, ...(IO_LOOKS[formOf(tier)] ?? []).filter((q) => free(q))];
}

/** What a set of connectors shows from over the board: the top one of each column. */
export const ioTops = (plan: readonly IoPort[]): IoPort[] =>
  plan.filter((p) => !plan.some((q) => q.y === p.y && q.z > p.z));

/** The working ports the board leaves out: the stamped shield has their knockouts, a punched panel still in its place. */
export const ioKnockouts = (feat: IoFeatures): IoPort[] =>
  IO_PORTS.filter((p) => (p.kind === 'rj45' || p.kind === 'dp') && !fitted(p, feat));

/** A housing that holds a stack of connectors, its steel or black plastic front flush with the shield. */
export interface IoHousing {
  y: number;
  /** Half its width along the edge. */
  h: number;
  z0: number;
  z1: number;
  plastic: boolean;
  ports: IoPort[];
}

/** The housings of a set of connectors: those in one column share one, from the board up to over the top one. A video port, a D-sub, a post or a button stands alone. */
export function ioHousings(plan: readonly IoPort[]): IoHousing[] {
  const out: IoHousing[] = [];
  for (const p of plan) {
    const h = IO_HOUSE[p.kind];
    if (h === undefined) {
      continue;
    }
    const top = p.z + (p.kind === 'usbc' || p.kind === 'usb' ? 90 : IO_HALF[p.kind].z + 10);
    const same = out.find((q) => q.y === p.y);
    if (same) {
      same.h = Math.max(same.h, h);
      same.z1 = Math.max(same.z1, top);
      same.ports.push(p);
    } else {
      out.push({ y: p.y, h, z0: 24, z1: top, plastic: p.kind === 'jack' || p.kind === 'optical', ports: [p] });
    }
  }
  return out;
}
