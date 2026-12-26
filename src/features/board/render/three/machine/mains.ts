// The mains cords (machine3d.ts, `buildRoomCords`): in the room each drops through the desk's grommet to the wall socket; on the studio's wall
// it runs whole to its outlet.
import { Group, Quaternion, Vector3 } from 'three';
import { mat } from '@/core/render/three/materials';
import { seeThrough, tag, unseen } from '@/core/render/three/pick';
import { reversed } from '../power/runs';
import { cableMesh, hangPts } from '../wires3d';
import { nth } from './keys';
import { roomPlates, underDesk } from '../roomwall';
import { wallEngage, wallModel } from './swiss';
import { addRig, pieceOf } from './rigs';
import type { Look, MachineParts, Mesh, Outside, Rest, RopeEnd, Seat, V3 } from './types';

/** A mains cord: its cable id and where it leaves its device. The monitor's (`monmains`) is plugged for good: no cable of the game, nothing to pick. */
interface Mains {
  id: 'pcmains' | 'monmains';
  from: RopeEnd;
}

/** Is this the cord that is plugged for good? */
const isStill = (id: Mains['id']): boolean => id === 'monmains';

/**
 * How a room's mains cord hangs over the desk, from its device to the grommet, and under it, down to its plug. Under the desk it is long enough for
 * a loose plug to lie on the floor by the wall; plugged in, what is spare hangs in a loop under the plug, clear of the floor.
 */
const OVER = { slack: 1.08, extra: 420, stiff: 0.65, n: 30 },
  UNDER = { slack: 1.02, extra: 3900, stiff: 0.6, n: 40 };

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

/** A room's mains cord: its place in the grommet. */
type RoomMains = Mains & { dx: number };

/**
 * Where the PC's loose plug lies on the floor under the desk: its mouth's x and z, and how far it is turned (its cord comes to it from the east, so it
 * does not hang over the ISP's plate). `UP`: half its height.
 */
const LAID = { x: -3250, z: 2500, yaw: -0.3 } as const,
  UP = 280;

/** A loose plug flat on the floor (at height `floor`), its pins toward the room and its cord toward the wall. `turn`: its turn in its socket, taken off. */
function laid(turn: number, floor: number): Rest['pose'] {
  const { x, z, yaw } = LAID,
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI + yaw);
  return { at: [x, floor + UP, z], q: q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -turn)) };
}

/** The part of a cord that lies over the desk, with the hand's grip on it; nothing grabs the monitor's (`still`). */
const overDesk = (run: V3[], cord: Outside['cord'], still: boolean): Group =>
  new Group().add(...(still ? [seeThrough(cableMesh(run, cord))] : [cableMesh(run, cord), grabOf(run, cord)]));

/**
 * A mains cord in the room: it runs from its device through the desk's grommet for good; what the player moves is the plug under the desk. It lies
 * loose on the floor by the wall and goes into its socket of the plate low on the column (`roomPlates`), a real Swiss plug in a real recess, as on
 * the studio's wall. `dx`: its place in the grommet.
 */
export function roomMains(m: MachineParts, o: Outside, c: RoomMains): void {
  const { id, from, dx } = c,
    { dg, cord } = o,
    still = isStill(id);
  if (!still && !o.has(id)) {
    return;
  }
  const g = tag(new Group(), `cable.${id}`),
    hole: V3 = [dg.x + dx, o.deskTop + 10, dg.mz],
    low: RopeEnd = { at: [dg.x + dx, o.under - 10, dg.mz], dir: [0, -1, 0] };
  const { outlet, turn } = roomPlates().mains,
    seat: Seat = { at: outlet[id], axis: [0, 0, 1] },
    hang = UNDER;
  const floor = underDesk(),
    ground = nth(floor.planes, 0);
  // (a mains cord holds its bends wide: it leaves each end straight for four of its radius, and what is spare of it lies on the desk)
  const lead = cord.r * 4,
    run = hangPts(from, { at: hole, dir: [0, 1, 0] }, { look: cord, env: o.room, ...OVER, lead });
  g.add(
    pieceOf(m, { id: `${id} over the desk`, from: [run, cord] }, () => ({ root: overDesk(run, cord, still) })).root,
  );
  addRig(
    m,
    {
      id,
      name: 'the wall socket',
      target: 'socket',
      look: cord,
      env: floor,
      fixed: [low],
      model: wallModel(cord, seat, turn[id]),
      seat,
      canSeat: true,
      engage: wallEngage(),
      seated: (ex) => [hangPts(low, nth(ex, 0), { ...hang, lead, look: cord, env: floor })],
      deck: ground,
      still,
      laid: laid(turn[id], ground.d),
      n: hang.n,
      stiff: hang.stiff,
      lead,
      // (the power comes from the wall: out of the plug, up through the desk's hole and along the cord to its device)
      power: { out: true, beyond: [low.at, ...reversed(run)] },
    },
    { g, seated: still || o.on(id) },
  );
  m.wires.add(g);
}

/**
 * A mains cord on the studio's wall: one piece from its device to its plug in the outlet, a real Swiss type 12 plug in a real type 13 recess, turned as
 * the socket of the pinwheel it goes into: the power runs out of the plug.
 */
export function wallMains(m: MachineParts, o: Outside, { id, from }: Mains): void {
  const { w, stage, cord } = o,
    still = isStill(id);
  if (!(still || o.has(id)) || !w || !stage) {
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
      still,
      n: hang.n,
      stiff: hang.stiff,
      lead: cord.r * 2.5,
      power: { out: true },
    },
    { g, seated: still || o.on(id) },
  );
  m.wires.add(g);
}
