// Where the network lens's path runs (docs/render/net.md "The network lens"): the room's plate, the ISP's lead and the router, then the machine's own LAN lead. The
// room's places are read at the layout of the PC on the desk, and moved into the space of the PC in focus, which can stand on the bench.
import type { V3 } from '@/core/render/three/rope';
import { into } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { ROUTER_SPOT } from '@/features/board/render/layout/layout';
import type { Machine3D } from '@/features/board/render/three/machine3d';
import { roomLeadPts, roomPlates } from '@/features/board/render/three/roomwall';
import { LEAD_LOOK } from '@/features/board/render/three/studiowall/lead';
import type { WallNet } from '@/features/board/render/three/studiowall/plan';
import { ispTier, routerTier } from '@/features/board/render/three/studiowall3d';
import type { Snapshot } from '@/worker/protocol';
import type { NetAnchors } from './shape';

type Stand = standTypes.Stand;

/** The room round the PC in focus: how to read its layout, and the LAN lead's way from the router to the trunk behind the bench (null: the PC on the desk). */
export interface LensRoom {
  atDesk: <T>(fn: () => T) => T;
  lan: readonly V3[] | null;
}

/** The room of a PC that stands alone (the Build my PC stage). */
const ALONE: LensRoom = { atDesk: (fn) => fn(), lan: null };

/** The tiers of the router and of the plan the snapshot has (null: none). */
const netFitted = (s: Snapshot): WallNet => ({ router: routerTier(s.net?.router?.id), isp: ispTier(s.net?.isp?.id) });

/** The places the room gives, as the PC that stands at `spot` has them. */
function roomPart(fitted: WallNet, spot: Readonly<Stand>): Pick<NetAnchors, 'plate' | 'isp' | 'router'> {
  const { isp } = roomPlates(),
    rs = ROUTER_SPOT,
    off = (p: V3): V3 => into(spot, p);
  return {
    plate: {
      at: off([(isp.x0 + isp.x1) / 2, (isp.y0 + isp.y1) / 2, isp.z]),
      hw: (isp.x1 - isp.x0) / 2,
      hh: (isp.y1 - isp.y0) / 2,
    },
    isp: {
      pts: fitted.router === null || fitted.isp === null ? [] : roomLeadPts(fitted).map((p) => off(p)),
      r: LEAD_LOOK.r,
    },
    router: { at: off([rs.x + rs.w / 2, -(rs.y + rs.h / 2), 800]), hw: rs.w / 2, hh: rs.h / 2 },
  };
}

/** The path's places for this machine, in its own space, from the room's props and the machine's own lead. */
export function anchorsOf(s: Snapshot, machine: Machine3D, room: LensRoom = ALONE): NetAnchors {
  const { at } = machine.spot,
    lan = machine.cableRuns().find((r) => r.id === 'lan'),
    before = room.lan?.map((p): V3 => into(at, p));
  const os = s.storage.find((d) => d.hasOs),
    drive = os?.members ? s.storage.find((d) => d.slot === s.os?.slot) : os,
    box = drive ? machine.partBox(drive.deviceId) : null;
  return {
    ...room.atDesk(() => roomPart(netFitted(s), at)),
    lan: lan
      ? {
          strands: before ? [before, ...lan.strands] : lan.strands,
          seated: lan.seated,
          jack: lan.seat.at,
          r: lan.r,
        }
      : null,
    drive: box ? [(box.min[0] + box.max[0]) / 2, box.max[1], (box.min[2] + box.max[2]) / 2] : null,
  };
}
