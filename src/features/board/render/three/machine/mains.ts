// The mains cords (machine3d.ts, `buildRoomCords`): in the room each drops through the desk's grommet to the wall socket; on the studio's wall
// it runs whole to its outlet.
import { Group, Quaternion, Vector3 } from 'three';
import { tag } from '@/core/render/three/pick';
import { mainsRun, runEnd, studioRise } from '../roomruns';
import { hangPts } from '../wires3d';
import { nth } from './keys';
import { stillPart, upstream } from './mains-still';
import { roomPlates, underDesk } from '../roomwall';
import { wallEngage, wallModel } from './swiss';
import { addRig, pieceOf } from './rigs';
import type { MachineParts, Outside, Rest, RopeEnd, Seat, V3 } from './types';

/** A mains cord: its cable id and where it leaves its device. The monitor's (`monmains`) is plugged for good: no cable of the game, nothing to pick. */
interface Mains {
  id: 'pcmains' | 'monmains';
  from: RopeEnd;
}

/** What each mains cord goes into, as its rig says it. */
const SOCKET = { name: 'the wall socket', target: 'socket', canSeat: true } as const;

/** Is this the cord that is plugged for good? */
const isStill = (id: Mains['id']): boolean => id === 'monmains';

/**
 * How a room's mains cord hangs over the desk, from its device to the grommet, and from the raceway's foot to its plug. The PC's is long enough there for
 * a loose plug to lie on the floor by the wall; plugged in, what is spare hangs in a loop under the plug, clear of the floor. The monitor's has no more than it needs.
 */
const OVER = { slack: 1.08, extra: 420, stiff: 0.65, n: 30 },
  UNDER = { slack: 1.02, stiff: 0.6, n: 40 },
  SPARE = { pcmains: 2700, monmains: 800 } as const;

/** A room's mains cord: its place in the grommet. */
type RoomMains = Mains & { dx: number };

/** Where the PC's loose plug lies on the floor under the desk: its mouth's x and z, and how far it is turned (its cord comes to it from the raceway, west of it). */
const LAID = { x: -4400, z: 2600, yaw: 0.4 } as const;

/** A loose plug flat on the floor (at height `floor`), its pins toward the room and its cord toward the wall. `turn`: its turn in its socket, taken off. */
function laid(turn: number, floor: number): Rest['pose'] {
  const { x, z, yaw } = LAID,
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI + yaw);
  return { at: [x, floor, z], q: q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -turn)) };
}

/**
 * A mains cord in the room: it runs from its device through the desk's grommet, under the desk and down the raceway for good; what the player moves is the
 * plug from the raceway's foot on. It lies loose on the floor by the wall and goes into its socket of the plate low on the column (`roomPlates`), a real Swiss plug in a real recess, as on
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
    way = mainsRun(id, hole),
    low = runEnd(way, 'last');
  const { outlet, turn } = roomPlates().mains,
    seat: Seat = { at: outlet[id], axis: [0, 0, 1] },
    hang = { ...UNDER, extra: SPARE[id] };
  const floor = underDesk(),
    ground = nth(floor.planes, 0);
  // (a mains cord holds its bends wide: it leaves each end straight for four of its radius, and what is spare of it lies on the desk)
  const lead = cord.r * 4,
    run = hangPts(from, { at: hole, dir: [0, 1, 0] }, { look: cord, env: o.room, ...OVER, lead });
  g.add(
    pieceOf(m, { id: `${id} over the desk`, from: [run, way, cord] }, () => ({
      root: stillPart({ run, way }, cord, still),
    })).root,
  );
  addRig(
    m,
    {
      id,
      ...SOCKET,
      look: cord,
      env: floor,
      fixed: [low],
      model: wallModel(cord, seat, turn[id]),
      seat,
      engage: wallEngage(),
      seated: (ex) => [hangPts(low, nth(ex, 0), { ...hang, lead, look: cord, env: floor })],
      deck: ground,
      still,
      laid: laid(turn[id], ground.d),
      n: hang.n,
      stiff: hang.stiff,
      lead,
      // (the power comes from the wall: out of the plug, up through the desk's hole and along the cord to its device)
      power: { out: true, beyond: upstream({ run, way }) },
    },
    { g, seated: still || o.on(id) },
  );
  m.wires.add(g);
}

/** How far under the studio's mains plate a cord's last clip is, and how a cord lies on the floor to the wall. */
const UNDER_PLATE = 1300,
  ALONG = { slack: 1.12, extra: 500, stiff: 0.4, n: 34 };

/**
 * A mains cord on the studio's wall: from its device over the floor to the wall and up it in clips for good; what the player moves is the end from the last
 * clip to the outlet, a real Swiss type 12 plug in a real type 13 recess, turned as the socket of the pinwheel it goes into: the power runs out of the plug.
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
    hang = { slack: 1.1, extra: 150, stiff: 0.6, n: 24 },
    ground = nth(stage.planes, 0),
    lead = cord.r * 2.5;
  const rise = studioRise({
      x: at[0],
      floor: ground.d,
      face: w.plan.face.z,
      to: w.plan.mains.y0 - UNDER_PLATE,
      r: cord.r,
    }),
    run = hangPts(from, runEnd(rise.pts, 'first'), { ...ALONG, look: cord, env: stage }),
    last = runEnd(rise.pts, 'last');
  g.add(
    pieceOf(m, { id: `${id} on the wall`, from: [run, rise, cord] }, () => ({
      root: stillPart({ run, way: rise.pts, holds: rise.holds }, cord, still),
    })).root,
  );
  addRig(
    m,
    {
      id,
      ...SOCKET,
      look: cord,
      env: stage,
      fixed: [last],
      model: wallModel(cord, seat, roll),
      seat,
      engage: wallEngage(),
      seated: (ex) => [hangPts(last, nth(ex, 0), { ...hang, lead, look: cord, env: stage })],
      deck: ground,
      still,
      n: hang.n,
      stiff: hang.stiff,
      lead,
      power: { out: true, beyond: upstream({ run, way: rise.pts }) },
    },
    { g, seated: still || o.on(id) },
  );
  m.wires.add(g);
}
