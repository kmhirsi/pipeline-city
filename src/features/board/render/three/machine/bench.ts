// The cords out of the PC that stands on the bench (machine3d.ts, `buildRoomCords`): what they are built with, and the part of each that never moves. Each comes
// up between the glass and the bench's stone, out of the trunk along the foot of the glass (`benchruns.ts`); what the player moves is its end at the PC.
import { Group } from 'three';
import { BENCH } from '@/features/room/render/three/roomplan';
import { CASE, DESK_Y } from '../../layout/layout';
import { GAP_Z, trunkWay } from '../benchruns';
import { cableMesh } from '../wires3d';
import { pieceOf } from './keep';
import type { Env, Look, MachineParts, Object3D, P3, V3 } from './types';

type CordId = 'video' | 'lan' | 'pcmains';

/** The bench's back edge as the cords know it (the machine's space). */
export interface BenchSide {
  /** Where each cord comes up behind the stone. */
  holes: Record<CordId, V3>;
  /** The way of each up to there, from the column along the trunk. */
  ways: Record<CordId, V3[]>;
  /** How much of each lies on it, loose (`CableRig.tail`). */
  tails: Record<CordId, number>;
}

/** The cords' lanes behind the bench: how far west of the case. Loose, their plugs lie side by side between the case and the aloe's pot. */
const LANES = { pcmains: 380, lan: 860, video: 1280 } as const;

/** How much of a loose cord lies on the bench: the rest slips back behind it, so three plugs lie apart and none hangs over the edge. */
const TAILS = { pcmains: 4300, lan: 3700, video: 2900 } as const;

/** The bench's back edge for a PC that stands `off` from the desk's place. */
export function benchSide(off: P3): BenchSide {
  const hole = (id: CordId): V3 => [CASE.x - LANES[id], 10 - DESK_Y, GAP_Z - off.z],
    holes = { video: hole('video'), lan: hole('lan'), pcmains: hole('pcmains') };
  return {
    holes,
    tails: TAILS,
    ways: {
      video: trunkWay(holes.video, off),
      lan: trunkWay(holes.lan, off),
      pcmains: trunkWay(holes.pcmains, off),
    },
  };
}

/** What a cord meets there: the bench's stone to its front edge (no plug hangs over it), the glass behind it and the case. */
export const benchEnv = (off: P3, caseBox: Env['solids'][number]): Env => ({
  planes: [
    { n: [0, 1, 0], d: -DESK_Y },
    { n: [0, 0, 1], d: 40 - off.z },
    { n: [0, 0, -1], d: off.z - BENCH.z1 + 150 },
  ],
  solids: [caseBox],
});

/** The cord's still part: out of the trunk (what is before it is inside), up behind the stone and a little into the player's end, so no seam shows. */
export function riseOf(way: readonly V3[], look: Look): Group {
  const pts = way.slice(1),
    [x, y, z] = pts.at(-1) ?? [0, 0, 0];
  return new Group().add(cableMesh([...pts, [x, y + 30, z]], look));
}

/** The still part, kept from one build of the cables to the next. */
export const benchRise = (m: MachineParts, way: readonly V3[], { id, look }: { id: string; look: Look }): Object3D =>
  pieceOf(m, { id: `${id} behind the bench`, from: [way, look] }, () => ({
    root: riseOf(way, look),
  })).root;
