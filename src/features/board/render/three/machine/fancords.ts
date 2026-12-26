// The fans' cords (machine3d.ts, `buildCables`): from the fan to its header; the case fans' from the slot in the tray over the hub to the hub's
// headers. The power goes from the header, out to the fan.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { hubHeaders } from '@/features/room/render/desk/props/case';
import { FAN_SLOT } from '../../layout/layout';
import { fanCordPlans } from '../../wiring/fancords';
import { fromSlot } from '../wires3d';
import { addRig, holeIn } from './rigs';
import type { Cord, Inside, Look, MachineParts } from './types';
import { hubCord } from './hub-cord';
import { partCord } from './part-cord';

/** The fans' cords, one at a time. */
export function* fanCords(m: MachineParts, c: Inside): Generator<void> {
  // (a sleeved lead 1.7 mm thick: half its header's 3.3)
  const look: Look = { r: 20, base: '#14161c', accent: c.T.mul },
    hubSlot = holeIn(m, FAN_SLOT);
  m.wires.add(hubSlot);
  const hubEnds = fromSlot(FAN_SLOT, hubHeaders().length + 1);
  for (const p of fanCordPlans()) {
    if (!c.has(p.id)) {
      continue;
    }
    const g = tag(new Group(), `cable.${p.id}`),
      plugged = c.on(p.id),
      k: Cord = { p, look, c, hubEnds };
    addRig(m, p.id.startsWith('fan:') ? hubCord(m, k) : partCord(m, k), { g, seated: plugged });
    m.wires.add(g);
    yield;
  }
}
