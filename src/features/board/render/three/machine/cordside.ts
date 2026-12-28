/* oxlint-disable import/max-dependencies -- the places a cord can come out at, each in its own module */
// The cords out of a PC that does not stand on the desk (machine3d.ts, `buildRoomCords`): what they are built with, and the part of each that never moves. On the
// bench each comes up between the glass and the bench's stone, out of the trunk along the foot of the glass (`benchruns.ts`); on a shelf it comes out of the duct
// beside the boards, and under the desk out of the trunk (`skirtruns.ts`). What the player moves is its end at the PC.
import { Group } from 'three';
import { into, outOf, turned } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { BENCH, FLOOR_Y } from '@/features/room/render/three/roomplan';
import { BAYS, SHELF, bayOf } from '@/features/room/render/three/spots';
import { CASE, DESK_Y } from '../../layout/layout';
import { GAP_Z, trunkWay } from '../benchruns';
import { roomPlates } from '../roomwall';
import { DUCT, cordWay } from '../skirtruns';
import { cableMesh } from '../wires3d';
import { pieceOf } from './keep';
import type * as spotTypes from './spot';
import type { Env, Look, MachineParts, Object3D, RopeEnd, RopePlane, V3 } from './types';

type Stand = standTypes.Stand;

type CordId = 'video' | 'lan' | 'pcmains';

/** One cord as the machine's space has it: where it comes out of what holds it, its way to there, and how much of it lies there, loose (`CableRig.tail`). */
export interface CordEnd {
  end: RopeEnd;
  way: V3[];
  tail: number;
}

/** What the cords of a PC off the desk come out of, and what they meet there (the machine's space). */
export interface CordSide {
  cords: Record<CordId, CordEnd>;
  planes: RopePlane[];
}

/**
 * The cords' lanes behind the bench: how far west of the case. Loose, their plugs lie side by side between the case and the aloe's pot, and fill all of that space:
 * the LAN lead goes to the fastest jack, and a 40G card's plug is half as wide again as an RJ45 one (432 beside the mains plug's 644 and the video plug's 426).
 */
const LANES = { pcmains: 332, lan: 879, video: 1317 } as const;

/** How much of a loose cord lies there: the rest slips back into what holds it, so the plugs lie apart (a 40G card's too, 1,380 long) and none hangs over the edge. */
const TAILS = {
  bench: { pcmains: 4300, lan: 3280, video: 2280 },
  shelf: { pcmains: 5300, lan: 3080, video: 2550 },
  under: { pcmains: 5600, lan: 5000, video: 4000 },
} as const;

/** The bench's back edge for a PC that stands `off` from the desk's place. */
function benchSide(off: Readonly<Stand>): CordSide {
  const cord = (id: CordId): CordEnd => {
    const hole: V3 = [CASE.x - LANES[id], 10 - DESK_Y, GAP_Z - off.z];
    return { end: { at: hole, dir: [0, 1, 0] }, way: trunkWay(hole, off), tail: TAILS.bench[id] };
  };
  return {
    cords: { video: cord('video'), lan: cord('lan'), pcmains: cord('pcmains') },
    // the bench's stone to its front edge (no plug hangs over it), the glass behind it
    planes: [
      { n: [0, 1, 0], d: -DESK_Y },
      { n: [0, 0, 1], d: 40 - off.z },
      { n: [0, 0, -1], d: off.z - BENCH.z1 + 150 },
    ],
  };
}

/** The wall and the front edge of what the PC stands on, as its own space has them: `z` of the wall there, and the depth to the edge. */
const between = (wall: number, depth: number): RopePlane[] => [
  { n: [0, 1, 0], d: -DESK_Y },
  { n: [0, 0, 1], d: wall + 40 },
  { n: [0, 0, -1], d: -(wall + depth - 150) },
];

/** The cords of a PC on a shelf or under the desk. */
function placeSide({ id: place, at }: spotTypes.PcSpot): CordSide {
  const on = bayOf(place),
    cord = (id: CordId): CordEnd => {
      const w = cordWay(place, id, at.x + CASE.x);
      return {
        end: { at: into(at, w.at), dir: turned(w.dir, -at.turn) },
        way: w.way.map((p) => into(at, p)),
        tail: TAILS[on ? 'shelf' : 'under'][id],
      };
    };
  const wall = on ? into(at, [BAYS[on.bay].at.x, -FLOOR_Y, BAYS[on.bay].at.z])[2] : -at.z;
  return {
    cords: { video: cord('video'), lan: cord('lan'), pcmains: cord('pcmains') },
    planes: between(wall, on ? SHELF.z1 : 12_000),
  };
}

/** What the cords of the PC at `spot` come out of; null: it is on the desk. */
export function cordSide(spot: spotTypes.PcSpot): CordSide | null {
  if (spot.id === 'desk') {
    return null;
  }
  return spot.id === 'bench' ? benchSide(spot.at) : placeSide(spot);
}

/** The wall socket's plate in the machine's space (y up), and how far off the wall its face is there (absent: at the plugs' own depth). */
export interface Outlet {
  x: number;
  y: number;
  hx: number;
  hy: number;
  z?: number;
}

/** Half the mark of the socket strip in a shelf's duct, and how high over the board it is. */
const STRIP = { half: 330, up: 330 } as const;

/** The socket the PC at `spot` hangs on: the room's own plate, or the strip in the duct beside its board. */
export function outletOf({ id: place, at }: spotTypes.PcSpot): Outlet {
  const { x, y, hx, hy } = roomPlates().plate,
    on = bayOf(place);
  if (on) {
    const [ox, oy, z] = into(
      at,
      outOf(BAYS[on.bay].at, [(DUCT.x0 + DUCT.x1) / 2, (SHELF.tops[on.board ?? 0] ?? 0) + STRIP.up, DUCT.z1]),
    );
    return { x: ox, y: oy, hx: STRIP.half, hy: STRIP.half / 2, z };
  }
  return place === 'desk' ? { x, y, hx, hy } : { x: x - at.x, y: y - at.y, hx, hy, z: 60 - at.z };
}

/** What a cord meets there: the planes and the case. */
export const sideEnv = ({ planes }: CordSide, caseBox: Env['solids'][number]): Env => ({ planes, solids: [caseBox] });

/** The cord's still part: out of what holds it (what is before it is inside) and a little into the player's end, so no seam shows. */
export function riseOf({ way, end }: CordEnd, look: Look): Group {
  const pts = way.slice(-2),
    [x, y, z] = end.at,
    [dx, dy, dz] = end.dir;
  return new Group().add(cableMesh([...pts, [x + dx * 30, y + dy * 30, z + dz * 30]], look));
}

/** The still part, kept from one build of the cables to the next. */
export const sideRise = (m: MachineParts, cord: CordEnd, { id, look }: { id: string; look: Look }): Object3D =>
  pieceOf(m, { id: `${id} out of the wall`, from: [cord, look] }, () => ({
    root: riseOf(cord, look),
  })).root;
