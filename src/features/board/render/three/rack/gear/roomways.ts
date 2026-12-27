// The sockets of the room that the half rack's leads go to (docs/render/rack.md "The gear"): the free one of the mains plate on the column, and a jack of the router on
// its shelf. The room says where they are (`roomwall.ts`); this turns them into the rack's own frame, with the way up the wall beside the network's lead.
import type { Object3D } from 'three';
import { DESK_Y } from '../../../layout/layout';
import { LAN_LOOK, shelfPlug } from '../../machine/lan-ends';
import { roomPlates } from '../../roomwall';
import { hangPts } from '../../wires3d';
import type * as layoutTypes from './layout';
import { mm } from './parts';

type V3 = layoutTypes.V3;

/** The jack of the router that the rack takes: the PC has the first, the second PC the next (`benchline.ts`). */
const JACK = 2;
/** The way up the wall and through the desk, beside the lead of the network (`ispRun`) and behind the second PC's (`benchruns.ts`), in the room; `under` and `over` count from the desk's layer. */
const WAY = { x: -3540, out: 975, wall: 82, under: 202, over: 851, west: -6730, high: 1500 } as const;

export interface RoomWays {
  ways: layoutTypes.GearPlan['ways'];
  /** The plug in the router's jack (the room's own model), in the room: the scene adds it. Null: no router, and the lead waits by the shelf. */
  plug: Object3D | null;
}

/** `foot`: the middle of the rack's rear on the floor, in the room; the rack is not turned. `router`: the tier of the router (`routerTier`). `lane`: the height at which the lead leaves the rack (mm). */
export function roomWays(
  { x, y, z }: { x: number; y: number; z: number },
  { router, lane = 428 }: { router: number | null; lane?: number },
): RoomWays {
  const own = ([a, b, c]: V3): V3 => [(a - x) / mm(1), (b - y) / mm(1), (c - z) / mm(1)],
    { sockets, outlet } = roomPlates().mains,
    taken = new Set(Object.values(outlet).map((o) => o.join(' '))),
    free = sockets.find((s) => !taken.has(s.at.join(' '))) ?? sockets[0],
    under = WAY.under - DESK_Y,
    over = WAY.over - DESK_Y,
    plug = shelfPlug(router, JACK, 'rj45'),
    end = plug.strands[0]?.at ?? [WAY.west, 0, WAY.wall],
    top: [number, number, number] = [WAY.west, end[1] - WAY.high, WAY.wall],
    drop = hangPts(
      { at: top, dir: [0, 1, 0] },
      { at: end, dir: [0, 0, 1] },
      {
        look: LAN_LOOK,
        env: { planes: [{ n: [0, 0, 1], d: 40 }], solids: [] },
        slack: 1.08,
        extra: 300,
        stiff: 0.4,
        n: 12,
      },
    );
  const [ex, , wz] = own([WAY.x, 0, WAY.wall]),
    up: V3[] = [
      [WAY.x, under, WAY.wall],
      [WAY.x, under, WAY.out],
      [WAY.x, over, WAY.out],
      [WAY.x, over, WAY.wall],
      [WAY.west, over, WAY.wall],
      ...drop.slice(0, -1),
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
