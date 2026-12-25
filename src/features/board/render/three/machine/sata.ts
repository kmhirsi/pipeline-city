// The drives' cables (machine3d.ts, `buildCables`): each drive's data cable from its port on the board's edge into a slot in the gutter; at the
// drive, its data and power cables leave the sockets on its end and go back through the cage.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { GEO } from '../../layout/layout';
import { cageGrommet } from '../drivecage3d';
import { sataPlug } from '../sockets3d';
import { fromSlot, hung, solidsNear } from '../wires3d';
import { idx } from '../parts';
import { DATA, driveCable } from './drivecord';
import { holeIn, pieceOf } from './keep';
import type { DeviceSnap, Inside, MachineParts, Object3D, RectLike, RopeEnd } from './types';

/** The slot in the gutter the data cables come through, as tall as the board's SATA ports, or null with none. */
function sataSlot(c: Inside): RectLike | null {
  const [first] = GEO.sata,
    last = GEO.sata.at(-1);
  return first !== undefined && last !== undefined
    ? { x: c.gx - 30, y: first.y - 60, w: 60, h: last.y + last.h - first.y + 120 }
    : null;
}

/** A box farther than this from its slot in the gutter is out of a data cable's way (the gutter runs along the board's edge). */
const REACH = 3000;

const hasSupply = (c: Inside): boolean => c.s.devices.some((x) => x.kind === 'psu');

/** A drive's cables (`cablesOf`), or the ones built before when nothing they are made from changed. */
function driveCables(m: MachineParts, c: Inside, at: { d: DeviceSnap; ends: readonly RopeEnd[] }): Object3D {
  const { d } = at,
    end = at.ends[idx(d.slot)],
    near = end ? solidsNear(c.env.solids, { c: end.at, reach: REACH, r: 0 }) : [],
    sockets = m.driveSockets.get(d.slot);
  return pieceOf(m, { id: `drive ${d.id}`, from: [d.slot, end, near, sockets, hasSupply(c)] }, () => ({
    root: cablesOf(m, c, { d, end }),
  })).root;
}

/** A drive's cables: the data cable from its port into the gutter, and at the drive its data and power cables (the power one only with a supply). */
function cablesOf(m: MachineParts, c: Inside, { d, end }: { d: DeviceSnap; end: RopeEnd | undefined }): Group {
  const i = idx(d.slot),
    port = GEO.sata[i],
    // (a pick of the cables is a pick of the drive, but they are not the drive: `findById`; they fade and come back with it: `partlatch.ts`)
    g = tag(new Group(), d.id);
  g.userData['along'] = d.id;
  if (port && end) {
    const p = sataPlug(port);
    g.add(p.root, hung(p.end, end, { look: DATA, env: c.env, natural: true, slack: 1.05, stiff: 0.7, n: 18 }));
  }
  const drive = m.driveSockets.get(d.slot),
    slot = cageGrommet(m.cages.find((x) => x.trays.some((t) => t.slot === i)) ?? m.cage);
  if (!drive) {
    return g;
  }
  driveCable(m, d, { g, slot, sock: drive.data, power: false });
  // (the power cable is the supply's: with none fitted there is no such cable)
  if (hasSupply(c)) {
    driveCable(m, d, { g, slot, sock: drive.power, power: true });
  }
  return g;
}

/** SATA: each drive's cables, one drive at a time. */
export function* sataCables(m: MachineParts, c: Inside): Generator<void> {
  const slot = sataSlot(c);
  if (slot) {
    m.wires.add(holeIn(m, slot));
  }
  const ends = slot ? fromSlot(slot, GEO.sata.length) : [];
  for (const d of c.s.devices) {
    if (d.kind !== 'storage' || !d.slot.startsWith('sata')) {
      continue;
    }
    m.wires.add(driveCables(m, c, { d, ends }));
    yield;
  }
}
