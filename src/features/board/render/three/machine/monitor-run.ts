// The video cable's run in the room (machine3d.ts, the video cable): under the desk, behind the monitor's stand and up to its HDMI port.
import { seatPlug } from '../cablerig3d';
import { hdmiPlug, hdmiReal } from '../plugs3d';
import { videoRun } from '../roomruns';
import { cableMesh, hangPts } from '../wires3d';
import { slab } from './bodies';
import { nth } from './keys';
import { GROMMET, videoHole } from './overdesk';
import type { Env, Group, Outside, RopeEnd, Seat } from './types';

/** The video cable's fixed run, put in `g`: from the monitor's back (its plug is built in), behind the stand and under the desk, up through its grommet. */
export function monitorRun(g: Group, o: Outside): Group {
  const { dg, deskTop, video, room, mp } = o,
    kg = videoHole();
  // the stand's column and foot (monitor3d.ts): the cable runs behind them
  const stand: Env = {
    planes: room.planes,
    solids: [...room.solids, ...[mp.column, mp.foot].map((b) => slab(b.r, b.z0, b.z1))],
  };
  const up: RopeEnd = { at: [kg.x, deskTop + 10, kg.z], dir: [0, 1, 0] },
    hang = { natural: true, handle: 0.4, stiff: 0.45, n: 34 };
  const monSeat: Seat = o.seats.video,
    mon = seatPlug(monSeat, hdmiPlug(hdmiReal(video.r)));
  const path = videoRun([dg.x, deskTop, dg.vz], [kg.x, deskTop, kg.z]),
    drop = hangPts(up, nth(mon.strands, 0), { ...hang, look: video, env: stand });
  return g.add(mon.root, cableMesh([...path, ...drop], video));
}

/** The video cable's fixed run on the stage, put in `g`: from its monitor's back (`seat`) down to the floor and into the same hole as the PC's end comes up by. */
export function stageRun(g: Group, { dg, deskTop, video, stage, room }: Outside, seat: Seat): Group {
  const mon = seatPlug(seat, hdmiPlug(hdmiReal(video.r))),
    hole: RopeEnd = { at: [dg.x - GROMMET.mains.dx, deskTop + 10, dg.mz], dir: [0, 1, 0] },
    hang = { slack: 1.1, extra: 500, stiff: 0.45, n: 34 },
    pts = hangPts(nth(mon.strands, 0), hole, { ...hang, look: video, env: stage ?? room });
  return g.add(mon.root, cableMesh(pts, video));
}
