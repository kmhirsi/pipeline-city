// The video cable (machine3d.ts, `buildRoomCords`): combed out of sight from the monitor's back, behind the stand, down through the keyboard's
// grommet by the wall (room3d.ts: the keyboard sits at MONITOR_Z + 3600), along under the top (over the tray) and up through the desk's grommet
// behind the case. What the player moves is the PC end: from that grommet over the desk to the board's HDMI port on the case's west side, or to a
// graphics card's display port, as the 2D game.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { seatPlug } from '../cablerig3d';
import { hdmiPlug, hdmiReal } from '../plugs3d';
import { hangPts } from '../wires3d';
import { nth } from './keys';
import { addRig, pieceOf } from './rigs';
import type { Env, MachineParts, Object3D, Outside, RopeEnd, Seat, V3 } from './types';
import { monitorRun, stageRun } from './monitor-run';
import { videoPorts } from './video-ports';

/** The run that never moves: the room's (`monitorRun`), or on the stage the one from its own monitor to the hole (`stageRun`). */
const monitorEnd = (m: MachineParts, o: Outside): Object3D =>
  pieceOf(
    m,
    {
      id: 'video at the monitor',
      from: [o.dg, o.deskTop, o.under, o.video, o.room, o.mp, o.seats.video, o.w?.monitor.video],
    },
    () => ({ root: o.w ? stageRun(new Group(), o, o.w.monitor.video) : monitorRun(new Group(), o) }),
  ).root;

/** The video cable, if it stands. */
export function* videoCable(m: MachineParts, o: Outside): Generator<void> {
  if (!o.has('video')) {
    return;
  }
  const { dg, deskTop, video, room } = o;
  const g = tag(new Group().add(monitorEnd(m, o)), 'cable.video'),
    { vz } = dg;
  // the PC end: where the sim has it (the board's port, or a card's), and the other ports it could go to
  const ports = videoPorts(o);
  const now = ports.find((p) => p.port === o.s.videoPort) ?? nth(ports, 0),
    axis: V3 = [-1, 0, 0];
  const seat: Seat = { at: now.at, axis },
    grom: RopeEnd = { at: [dg.x, deskTop + 10, vz], dir: [0, 1, 0] };
  const env: Env = o.stage ?? room,
    // (a braided lead 5 mm thick holds its bends wide: it leaves each end straight for four of its radius, then hangs in one arc)
    pc = { slack: 1.1, extra: 900, stiff: 0.7, n: 30, lead: video.r * 4 };
  // (one real plug for every port, plugs3d.ts: in the board's it is turned, its keyed side toward the board)
  const plug = (port: string) => () => seatPlug(seat, hdmiPlug(hdmiReal(video.r)), port === 'board' ? -Math.PI / 2 : 0);
  addRig(
    m,
    {
      id: 'video',
      name: 'the display port',
      target: 'io',
      look: video,
      env,
      fixed: [grom],
      model: plug(now.port),
      seat,
      canSeat: true,
      engage: 380,
      port: now.port === 'board' ? undefined : now.port,
      alts: ports.filter((p) => p !== now).map((p) => ({ port: p.port, at: p.at, model: plug(p.port) })),
      seated: (ex) => [hangPts(grom, nth(ex, 0), { ...pc, look: video, env })],
      deck: o.deck,
      n: pc.n,
      stiff: pc.stiff,
      lead: pc.lead,
    },
    { g, seated: o.on('video') },
  );
  m.wires.add(g);
  yield;
}
