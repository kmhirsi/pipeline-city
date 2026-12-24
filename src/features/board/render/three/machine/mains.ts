// The mains cords (machine3d.ts, `buildRoomCords`): in the room each drops through the desk's grommet to the wall socket; on the studio's wall
// it runs whole to its outlet.
import { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import { tag, unseen } from '@/core/render/three/pick';
import { reversed } from '../power/runs';
import { cableMesh, hangPts } from '../wires3d';
import { nth } from './keys';
import { roomEngage, roomModel, roomSeat, wallEngage, wallModel } from './swiss';
import { addRig } from './rigs';
import type { Env, Look, MachineParts, Mesh, Outside, RopeEnd, Seat, V3 } from './types';

/** A mains cord: its cable id and where it leaves its device. */
interface Mains {
  id: 'pcmains' | 'monmains';
  from: RopeEnd;
}

/** The floor under the desk a loose mains plug lies on, by the wall socket (nothing to weave through the desk). */
const floorOf = (o: Outside): Env => ({
  planes: [
    { n: [0, 1, 0], d: -o.geo.floor },
    { n: [0, 0, 1], d: 40 },
    { n: [0, -1, 0], d: -o.under },
  ],
  solids: [],
});

/** How a room's mains cord hangs over the desk, from its device to the grommet, and under it, down to its plug. */
const OVER = { slack: 1.08, extra: 420, stiff: 0.65, n: 30 },
  UNDER = { slack: 1.1, extra: 700, stiff: 0.6, n: 30 };

/**
 * A thin cord seen from afar is a pixel wide: an unseen sleeve three times as thick round it is what the pointer finds. A third of the run's
 * points are enough for it.
 */
function grabOf(run: V3[], cord: Look): Mesh {
  const grab = cableMesh(
    run.filter((_, i) => i % 3 === 0 || i === run.length - 1),
    { ...cord, r: cord.r * 3 },
  );
  grab.material = mat(0, { transparent: true, opacity: 0, depthWrite: false });
  return unseen(grab);
}

/** A room's mains cord: its wall socket, and its place in the grommet. */
type RoomMains = Mains & { socket: { x: number; y: number }; dx: number };

/**
 * A mains cord in the room: it runs from its device through the desk's grommet for good; what the player moves is the plug under the desk. It lies
 * loose on the floor by the wall socket and goes into its outlet (`socket`), out of the wall. `dx`: its place in the grommet.
 */
export function roomMains(m: MachineParts, o: Outside, c: RoomMains): void {
  const { id, from, socket, dx } = c,
    { dg, cord } = o;
  if (!o.has(id)) {
    return;
  }
  const g = tag(new Group(), `cable.${id}`),
    hole: V3 = [dg.x + dx, o.deskTop + 10, dg.mz],
    low: RopeEnd = { at: [dg.x + dx, o.under - 10, dg.mz], dir: [0, -1, 0] };
  // (the room's plate is drawn small, swisssocket3d.ts `ROOM_SOCKET`: its Swiss plug is built at the same scale, upright, its earth pin down)
  const seat = roomSeat(socket),
    hang = UNDER;
  const floor = floorOf(o),
    ground = nth(floor.planes, 0);
  // (a mains cord holds its bends wide: it leaves each end straight for four of its radius, and what is spare of it lies on the desk)
  const lead = cord.r * 4,
    run = hangPts(from, { at: hole, dir: [0, 1, 0] }, { look: cord, env: o.room, ...OVER, lead });
  g.add(cableMesh(run, cord), grabOf(run, cord));
  addRig(
    m,
    {
      id,
      name: 'the wall socket',
      target: 'socket',
      look: cord,
      env: floor,
      fixed: [low],
      model: roomModel(cord, seat),
      seat,
      canSeat: true,
      engage: roomEngage(),
      seated: (ex) => [hangPts(low, nth(ex, 0), { ...hang, lead, look: cord, env: floor })],
      deck: ground,
      n: hang.n,
      stiff: hang.stiff,
      lead,
      // (the power comes from the wall: out of the plug, up through the desk's hole and along the cord to its device)
      power: { out: true, beyond: [low.at, ...reversed(run)] },
    },
    { g, seated: o.on(id) },
  );
  m.wires.add(g);
}

/**
 * A mains cord on the studio's wall: one piece from its device to its plug in the outlet, a real Swiss type 12 plug in a real type 13 recess, turned as
 * the socket of the pinwheel it goes into: the power runs out of the plug.
 */
export function wallMains(m: MachineParts, o: Outside, { id, from }: Mains): void {
  const { w, stage, cord } = o;
  if (!o.has(id) || !w || !stage) {
    return;
  }
  const g = tag(new Group(), `cable.${id}`),
    at = w.plan.mains.outlet[id],
    roll = w.plan.mains.turn[id];
  const seat: Seat = { at, axis: [0, 0, 1] },
    hang = { slack: 1.4, extra: 600, stiff: 0.4, n: 40 },
    ground = nth(stage.planes, 0);
  addRig(
    m,
    {
      id,
      name: 'the wall socket',
      target: 'socket',
      look: cord,
      env: stage,
      fixed: [from],
      model: wallModel(cord, seat, roll),
      seat,
      canSeat: true,
      engage: wallEngage(),
      seated: (ex) => [hangPts(from, nth(ex, 0), { ...hang, look: cord, env: stage })],
      deck: ground,
      n: hang.n,
      stiff: hang.stiff,
      lead: cord.r * 2.5,
      power: { out: true },
    },
    { g, seated: o.on(id) },
  );
  m.wires.add(g);
}
