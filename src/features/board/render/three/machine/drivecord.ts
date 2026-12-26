// One cable at a SATA drive (`sata.ts`): its plug in the drive's receptacle, and the cable back into the slot behind the drive's cage.
import { Group } from 'three';
import { drivePlug } from '../drive3d';
import { fixing } from '../motion/fixings';
import { reversed } from '../power/runs';
import { TRAY_Z, cableMesh, hangPts } from '../wires3d';
import type { DeviceSnap, Look, MachineParts, RectLike, RopeEnd, V3 } from './types';

/** The data cable's look (2.6 mm thick), and the power cable's (3.5 mm, its wires in one sleeve). */
export const DATA: Look = { r: 30, base: '#4e5360', accent: null };
const BLACK: Look = { r: 40, base: '#16171b', accent: null };

/** How far a drive's plug backs out of its socket (layout units). */
const UNPLUG = 260;

/** One cable at the drive: its plug pushed into the receptacle, the cable back into the slot in the tray sheet behind its cage (`cageGrommet`). */
export function driveCable(
  m: MachineParts,
  d: DeviceSnap,
  at: { g: Group; slot: RectLike; sock: V3; power: boolean },
): void {
  const { g, slot, sock, power } = at,
    look = power ? BLACK : DATA;
  const p = drivePlug(power, sock, power ? 0x16_17_1b : 0xb3_26_2f);
  const back: RopeEnd = {
    at: [
      slot.x + slot.w * (power ? 0.62 : 0.38),
      Math.min(-(slot.y + 80), Math.max(-(slot.y + slot.h - 80), sock[1] - 260)),
      TRAY_Z - 30,
    ],
    dir: [0, 0, 1],
  };
  const pts = hangPts(p.end, back, {
    look,
    env: { planes: [], solids: [] },
    slack: 1.15,
    extra: 60,
    stiff: 0.7,
    n: 16,
  });
  // (the plug backs out of the drive before the tray slides: `motion/fixings.ts`. The tray sheet hides the cable's far end, so the cable goes with it)
  const plug = new Group().add(p.root, cableMesh(pts, look));
  g.add(fixing(plug, { of: d.slot, slide: [0, 0, -UNPLUG] }));
  // (the power cable is the lens's: from the slot behind the cage, where the supply's lead comes in, to the drive)
  if (power) {
    m.runs.set(`${d.id}:power`, {
      id: `${d.id}:power`,
      strands: [reversed(pts)],
      r: look.r,
      seated: true,
      seat: { at: sock, axis: [-1, 0, 0] },
      held: false,
      fed: true,
    });
  }
}
