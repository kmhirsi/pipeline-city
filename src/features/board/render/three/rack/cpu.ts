// A server's CPU under its passive heatsink, and the memory slots on each side of it: the PC's own slots and sticks (`ram3d.ts`).
import type { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import { DIMM_H } from '../../layout/layout';
import { screws } from '../casekit3d';
import { dimmSlot, ramStick } from '../ram3d';
import { SINK, TOP_Z, at, boardBox, fins } from './boardkit';
import type { Looks } from './kit';
import { mm } from './plan';

/** The pitch of the memory slots (mm), and the stick in every second one. */
const SLOT = 8.2,
  STICK = 'dimm-ecc';

/** A CPU under its passive heatsink: the socket's frame, a copper foot, the fins, the four spring screws at its ends; four slots on each side of it. */
export function cpu(g: Group, x: number, L: Looks): void {
  const alu = mat(0x95_9a_a3, { metalness: 0.75, roughness: 0.4 }),
    copper = mat(0xc0_79_3a, { metalness: 0.85, roughness: 0.34 }),
    { w, d, y, h } = SINK;
  g.add(
    boardBox(at(x, y, { w: w - 4, d: d + 8 }), [0, mm(3)], L.plastic),
    boardBox(at(x, y, { w: 56, d: 70 }), [mm(3), mm(4)], copper),
    boardBox(at(x, y, { w: w - 12, d: d + 16 }), [mm(4), mm(6)], L.satin),
  );
  fins(g, { x, y, w, d, h, pitch: 2.5 }, alu);
  const spots = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => ({ x: mm(x + sx * 26), y: -mm(y + sy * (d / 2 + 5)), z: TOP_Z + mm(6) })),
  );
  g.add(screws(spots, 'z+', mm(3), L.bright));
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const cx = x + s * (w / 2 + 3 + (k + 0.5) * SLOT - 0.6),
        r = { x: mm(cx) - 85, y: mm(y) - DIMM_H / 2, w: 170, h: DIMM_H },
        filled = k % 2 === 0;
      const { housing, latches } = dimmSlot(r, !filled);
      g.add(housing, latches);
      if (filled) {
        g.add(ramStick(STICK, r, { ecc: true, label: 'ECC' }).root);
      }
    }
  }
}
