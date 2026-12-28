// The sockets of the room that a half rack's leads go to (docs/render/rack.md "The gear"): under the desk the free one of the mains plate on the column, and a jack of
// the router on its shelf. The room says where they are (`roomwall.ts`); this turns them into the rack's own frame, with the way up the wall beside the network's lead.
// At a wall: the plate over the rack, and the raceway along the skirting.
import type { Object3D } from 'three';
import { HALF_OUTLET, RACEWAY } from '@/features/room/render/three/backwall/plan';
import { RACK_SPOT } from '@/features/room/render/three/roomplan';
import { DESK_Y } from '../../../layout/layout';
import { shelfPlug } from '../../machine/lan-ends';
import { roomPlates } from '../../roomwall';
import { MAINS } from '../../studiowall/plan';
import { pinwheel } from '../../swisssocket3d';
import type * as layoutTypes from './layout';
import { mm } from './parts';

type V3 = layoutTypes.V3;

/** The jack of the router that the rack takes: the PC has the first, the second PC the next (`benchline.ts`). */
const JACK = 2;
/** The way up the wall and through the desk, beside the lead of the network (`ispRun`) and behind the second PC's (`benchruns.ts`), in the room; `under` and `over` count from the desk's layer. */
const WAY = { x: -3540, out: 975, wall: 82, under: 202, over: 851, west: -6730 } as const;

export interface RoomWays {
  ways: layoutTypes.GearPlan['ways'];
  /** The plug in the router's jack (the room's own model), in the room: the scene adds it. Null: no router, and the lead waits by the shelf. */
  plug: Object3D | null;
}

/** A bay's half rack: its network lead goes down beside the west post into the raceway along the skirting, at this place across (mm) and this height. */
const DOWN = { x: -270, lane: 446 } as const;

/**
 * The ways of a half rack at the foot of a wall's bay (docs/ROOM_PLACES.md), the same at every bay: the mains lead goes up beside its east post to the lower right
 * socket of the plate over it (`HALF_OUTLET`), the network lead down into the raceway.
 */
export function bayWays(): layoutTypes.GearPlan['ways'] {
  const { 2: socket } = pinwheel(),
    wall = -RACK_SPOT.z0 / mm(1),
    { x, y } = HALF_OUTLET,
    z = wall + RACEWAY.d / 2 / mm(1);
  return {
    a: {
      at: [x / mm(1) + socket.x, y / mm(1) + socket.y, wall + MAINS.d / mm(1)],
      out: [0, 0, 1],
      up: [-Math.sin(socket.roll), Math.cos(socket.roll), 0],
    },
    b: null,
    data: {
      at: [DOWN.x, RACEWAY.top / mm(1), z],
      out: [0, 1, 0],
      plugged: true,
      via: [
        [DOWN.x, DOWN.lane, z],
        [DOWN.x, 120, z],
      ],
    },
  };
}

/** `foot`: the middle of the rack's rear on the floor, in the room; the rack is not turned. `router`: the tier of the router (`routerTier`). `lane`: the height at which the lead leaves the rack (mm). */
export function roomWays(
  { x, y, z }: { x: number; y: number; z: number },
  { router, lane = 446 }: { router: number | null; lane?: number },
): RoomWays {
  const own = ([a, b, c]: V3): V3 => [(a - x) / mm(1), (b - y) / mm(1), (c - z) / mm(1)],
    { sockets, outlet } = roomPlates().mains,
    taken = new Set(Object.values(outlet).map((o) => o.join(' '))),
    free = sockets.find((s) => !taken.has(s.at.join(' '))) ?? sockets[0],
    under = WAY.under - DESK_Y,
    over = WAY.over - DESK_Y,
    plug = shelfPlug(router, JACK, 'rj45'),
    end = plug.strands[0]?.at ?? [WAY.west, 0, WAY.wall];
  const [ex, , wz] = own([WAY.x, 0, WAY.wall]),
    // (off the wall before the desk's hole, out of it in an arch, and back to the wall along the desk)
    up: V3[] = [
      [WAY.x, under - mm(75), WAY.wall],
      [WAY.x, under - mm(18), WAY.out],
      [WAY.x, over + mm(36), WAY.out],
      [WAY.x - mm(80), over + mm(3), WAY.wall + mm(4)],
      [WAY.west, over + mm(3), WAY.wall + mm(2)],
      // (under the shelf off the wall, up in front of it, and in one round into the plug)
      [WAY.west, end[1] - mm(150), WAY.wall],
      [end[0], end[1] - mm(66), end[2] + mm(31)],
      [end[0], end[1], end[2] + mm(35)],
    ];
  return {
    ways: {
      a: { at: own(free?.at ?? [0, 0, 0]), out: [0, 0, 1] },
      b: null,
      data: { at: own(end), out: [0, 0, 1], plugged: true, via: [[ex, lane, wz], ...up.map((c) => own(c))] },
    },
    plug: router === null ? null : plug.root,
  };
}
