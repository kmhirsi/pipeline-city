// The socket a held plug lines up with (plughand3d.ts): the rig's own or another that takes it (`alts`: a network card's jack beside the board's),
// with the plug and the length of cable that it takes.
import { must } from '@/core/render/must';
import { disposeTree } from '@/core/render/three/geometry';
import { lengthOf } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import { freedom } from './cablerig3d';
import type * as cablerig3dTypes from './cablerig3d';
import { ghosted } from './plughandcore';
import type * as handTypes from './plughandtypes';

/** A socket that takes the held plug. */
interface Socket {
  seat: cablerig3dTypes.Seat;
  port: string | undefined;
  build: cablerig3dTypes.CableRig['model'];
}

/** How fast the cable comes to the length its socket takes (per second), and the least change worth a step (units). */
const LET_OUT = 9,
  LEAST = 2;

/** Put the plug a socket takes in the hand (in the rig's seat, as every model is built): its model and its strands' exits. */
function swap(l: handTypes.Live, build: cablerig3dTypes.CableRig['model']): void {
  const m = build(),
    inner = must(l.plug.parent, 'plug parent');
  ghosted(m);
  inner.remove(l.plug);
  disposeTree(l.plug);
  inner.add(m.root);
  l.plug = m.root;
  l.build = build;
  l.exits = m.strands;
  l.free = freedom(l.rig, m.strands, l.lengths);
}

/** Of the rig's sockets, the one nearest the pointer takes the plug. */
export function chooseSocket(l: handTypes.Live, dist: (seat: cablerig3dTypes.Seat) => number): void {
  const { rig } = l;
  let best: Socket = { seat: rig.seat, port: rig.port, build: rig.model };
  for (const a of rig.alts ?? []) {
    const other = { seat: { at: a.at, axis: rig.seat.axis }, port: a.port, build: a.model ?? rig.model };
    if (dist(other.seat) < dist(best.seat)) {
      best = other;
    }
  }
  if (best.build !== l.build) {
    swap(l, best.build);
  }
  l.seat = best.seat;
  l.port = best.port;
}

/** The strands of the cable as it will hang from the socket the plug lines up with now. */
export function homeStrands(l: handTypes.Live): ropeTypes.V3[][] {
  const { rig, seat } = l,
    key = seat.at.join(' '),
    known = l.homes.get(key);
  if (known) {
    return known;
  }
  const [x, y, z] = rig.seat.at,
    off: ropeTypes.V3 = [seat.at[0] - x, seat.at[1] - y, seat.at[2] - z];
  const strands = rig.seated(
    l.exits.map(({ at, dir }) => ({ at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], dir })),
  );
  l.homes.set(key, strands);
  return strands;
}

/** A socket farther along the machine takes more cable: it is let out, or taken in, on the way there. */
export function letOut(l: handTypes.Live, dt: number): void {
  if ((l.rig.alts?.length ?? 0) === 0) {
    return;
  }
  const k = 1 - Math.exp(-LET_OUT * dt);
  for (const [i, strand] of homeStrands(l).entries()) {
    const had = must(l.lengths[i], 'strand length'),
      gap = lengthOf(strand) - had;
    if (Math.abs(gap) > LEAST) {
      l.lengths[i] = had + gap * k;
      must(l.ropes[i], 'strand rope').resize(had + gap * k);
    }
  }
}
