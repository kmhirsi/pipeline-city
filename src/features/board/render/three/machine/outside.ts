// What the cords out of the case are built with (machine3d.ts, `buildRoomCords`): the desk and what stands on it (`overdesk.ts`), the monitor's
// seats, the desk's grommet the mains cords drop through, and the studio's wall when the stage has one.
import { DESK_TOP, MONITOR_Z } from '@/features/room/render/three/roomplan';
import { monitorSeats } from '@/features/room/render/three/monitor3d';
import { DESK_Y, MONITOR } from '../../layout/layout';
import { routerSolid, routerTier } from '../studiowall3d';
import { skirtSolid } from '../studiowall/plan';
import { cordSide, sideEnv } from './cordside';
import type * as sideTypes from './cordside';
import { standing } from './keys';
import { deskHole, GROMMET, overDesk } from './overdesk';
import type * as overdeskTypes from './overdesk';
import type { Env, Look, MachineParts, RoomGeo, Snapshot, StageWall } from './types';

/** The cords out of the case's build context: the desk's top and the wall behind it, with the case and the monitor on it (`OverDesk`), and the rest. */
export interface Outside extends overdeskTypes.OverDesk {
  s: Snapshot;
  geo: RoomGeo;
  has: (id: string) => boolean;
  on: (id: string) => boolean;
  deskTop: number;
  under: number;
  seats: ReturnType<typeof monitorSeats>;
  /** A mains cord is a real IEC lead's, 6.6 mm thick, in a plain jacket; the video cable is a braided HDMI lead, 5 mm thick. */
  cord: Look;
  video: Look;
  /** The desk's grommet the cords drop through, behind the case's west side: its middle, and where the video cable (`vz`) and the mains cords (`mz`) are in it. */
  dg: { x: number; z: number; vz: number; mz: number };
  w: StageWall | null;
  /** What the cords of a PC that does not stand on the desk come out of, and their ways to there. */
  side: sideTypes.CordSide | null;
  /** The studio's wall: its floor and its face are the cords' planes, the router, the case and the monitor's foot their solids. */
  stage: Env | null;
}

/** The studio's wall's room for the cords, or null in the room. */
function stageOf(o: Pick<Outside, 's' | 'w' | 'deskTop' | 'caseBox'>): Env | null {
  const { w } = o;
  return w
    ? {
        planes: [
          { n: [0, 1, 0], d: o.deskTop },
          { n: [0, 0, 1], d: w.plan.face.z + 60 },
        ],
        solids: [
          o.caseBox,
          routerSolid(w.plan, routerTier(o.s.net?.router?.id)),
          skirtSolid(w.plan),
          ...w.monitor.foot,
        ],
      }
    : null;
}

/** The context of `buildRoomCords` for the snapshot `s`. */
export function outsideOf(m: MachineParts, s: Snapshot, geo: RoomGeo): Outside {
  const alive = standing(s),
    has = (id: string): boolean => alive.some((c) => c.id === id),
    on = (id: string): boolean => alive.some((c) => c.id === id && c.connected);
  const cord: Look = { r: 76, base: '#18181b', accent: null },
    video: Look = { r: 58, base: '#1d1f24', accent: '#959aa3' };
  const { x, z } = deskHole(),
    dg = { x, z, vz: z + GROMMET.video, mz: z + GROMMET.mains.dz };
  const side = cordSide(m.spot),
    // (the room's desk is that of the PC on it; the layout is this one's, whose foot is on a shelf)
    ys = side ? DESK_Y : geo.ys,
    ends = { deskTop: -ys, under: -(ys + DESK_TOP), seats: monitorSeats(MONITOR, MONITOR_Z) };
  const over = overDesk(ys);
  const o = { s, geo, has, on, ...over, ...ends, cord, video, dg, w: m.wall, side };
  if (side) {
    o.room = sideEnv(side, o.caseBox);
  }
  return { ...o, stage: stageOf(o) };
}
