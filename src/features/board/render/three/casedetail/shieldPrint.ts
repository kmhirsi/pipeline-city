// The labels printed on the I/O shield (shield.ts): white on the better boards' black plate, stamped dark into the cheap boards' steel.
import type * as threeTypes from 'three';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { formOf } from '../../../sim/specs';
import { IO_HALF } from '../../layout/ioPorts';
import type * as ioTypes from '../../layout/ioPorts';
import type { IoPort } from '../../layout/pins';
import { tex } from '../casekit3d';
import type * as shieldCtxTypes from './shieldCtx';

type Shield = shieldCtxTypes.Shield;

const NAMES: Partial<Record<IoPort['kind'], string>> = {
  hdmi: 'HDMI',
  dp: 'DP',
  usbc: 'USB-C',
  din: 'PS/2',
  jack: 'AUDIO',
  optical: 'OPTICAL',
};
const USB: Record<string, string> = { usb2: 'USB 2.0', usb3: 'USB 3.0', usb32: 'USB 3.2' };

/** The name of a port, as the shield prints it. */
function nameOf({ tier, feat }: Shield, p: IoPort): string {
  if (p.kind === 'usb') {
    return USB[p.look === true ? (p.tone ?? '') : (['usb2', 'usb2', 'usb3', 'usb32'][formOf(tier)] ?? '')] ?? 'USB';
  }
  if (p.kind === 'rj45') {
    return feat.ethernetMbps >= 1000 ? `LAN ${feat.ethernetMbps / 1000}G` : 'LAN';
  }
  if (p.kind === 'button' || p.kind === 'dsub') {
    return { bios: 'BIOS', clr: 'CLR', vga: 'VGA', serial: 'COM' }[p.tone ?? ''] ?? '';
  }
  return NAMES[p.kind] ?? '';
}

/** Prints the lines `t` from the depth `z` on, centred on layout `y`. */
type At = (t: string[], y: number, z: number) => void;

/** The names of a column's ports past its last connector or knockout, each once, the top port's first. */
function columnNames(sh: Shield, at: At, { y, z1, ports }: Pick<ioTypes.IoHousing, 'y' | 'z1' | 'ports'>): void {
  const names = ports.toSorted((a, b) => b.z - a.z).map((p) => nameOf(sh, p)),
    ends = [...ports, ...sh.blanks, ...sh.plan].filter((p) => p.y === y).map((p) => p.z + IO_HALF[p.kind].z);
  at([...new Set(names)], y, BOARD_Z + Math.max(z1, ...ends) + 34);
}

/** The names of the connectors that stand alone, past their own edge; the Wi-Fi posts' name stands between them and the plate's edge. */
function loneNames(sh: Shield, at: At): void {
  for (const p of sh.plan) {
    if (['hdmi', 'dp', 'button'].includes(p.kind)) {
      at([nameOf(sh, p)], p.y, BOARD_Z + p.z + IO_HALF[p.kind].z + (p.kind === 'button' ? 12 : 26));
    }
  }
  const low = sh.plan.find((p) => p.kind === 'sma');
  if (low) {
    at(['Wi-Fi'], low.y - 142, BOARD_Z + 604);
  }
  const ports = sh.plan.filter((p) => p.kind === 'dsub');
  if (ports[0]) {
    columnNames(sh, at, { y: ports[0].y, z1: 0, ports });
  }
}

/** The labels of this shield, laid out as `decalX` lays a face across x (the canvas's x is depth, its y the layout y down). */
export function shieldPrint(sh: Shield): threeTypes.Texture | null {
  const { s, tier, feat, stamped } = sh,
    key = `io-print-${tier}-${feat.ethernetMbps}-${feat.usbPorts}-${feat.displayPorts}`,
    ink = stamped ? '36,40,48' : '232,236,242';
  return tex(key, 512, 1360, (c, w, h) => {
    const u = (z: number) => ((z - s.z0) / (s.z1 - s.z0)) * w,
      v = (y: number) => ((y - s.y0) / (s.y1 - s.y0)) * h;
    c.clearRect(0, 0, w, h);
    c.fillStyle = `rgba(${ink},0.9)`;
    c.strokeStyle = `rgba(${ink},0.45)`;
    c.lineWidth = 2;
    c.font = '600 21px system-ui, sans-serif';
    c.textBaseline = 'middle';
    const at: At = (lines, y, z) => {
      for (const [i, t] of lines.entries()) {
        c.fillText(t, u(z), v(y) + (i - (lines.length - 1) / 2) * 25);
      }
    };
    for (const q of sh.housings) {
      columnNames(sh, at, q);
      if (!stamped) {
        // a fine line from the names to the plate's edge marks the stack
        c.fillRect(u(BOARD_Z + 1020), v(q.y - q.h), 2, v(q.y + q.h) - v(q.y - q.h));
      }
    }
    loneNames(sh, at);
  });
}
