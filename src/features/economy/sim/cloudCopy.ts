// How fast the data of a client goes from one drive to another, and what it takes of the network (features/jobs/JOBS.md "Moving the data"). Plain helpers for cloudMove.ts.
// ALL NUMBERS ARE PLACEHOLDERS.

import { DISK_NET_MBPS, routerByTier } from '../../network/sim';
import { cablesNow } from '../../network/sim/cabling';
import type * as cabling from '../../network/sim/cabling';
import { wayTo } from '../../network/sim/switches';
import { cableHop, ROUTER_HOP, uplinkHop } from '../../network/sim/traffic';
import type * as traffic from '../../network/sim/traffic';
import type { Game } from '@/worker/game/game';

const COPY = {
  /** What a block of data is on the wire, in the megabytes of the network. */
  mbPerBlock: 12.5,
  /** The part of a drive or a cable that a copy may take: the clients have the rest. While a read waits at one of the drives, it takes half of that. */
  share: 0.5,
  /** The speed of a drive that the network has no number for, Mbit/s. */
  drive: 80,
} as const;

export interface CopyWay {
  from: Game;
  fromDrive: string;
  to: Game;
  toDrive: string;
}

/** Why no byte moves now, or null. */
export function copyWait({ from, fromDrive, to, toDrive }: CopyWay): string | null {
  for (const [g, id] of [
    [from, fromDrive],
    [to, toDrive],
  ] as const) {
    if (!g.powered) {
      return `${g.name} is off`;
    }
    if (!g.driveUp(id)) {
      return `${g.name} is not ready`;
    }
    if (from !== to && !g.linkUsable) {
      return `${g.name} is not on the network`;
    }
  }
  return null;
}

const driveMbps = (g: Game, id: string): number => DISK_NET_MBPS[g.osDrive(id)?.spec ?? ''] ?? COPY.drive;
const switchesTo = (jack: cabling.Jack | undefined): ReturnType<typeof wayTo> =>
  jack?.at === 'switch' ? wayTo(jack.sw) : [];

/** The cables, uplinks and the router between two machines, each with its speed. Two machines on one switch do not need the rest. */
function hopsOf({ from, to }: CopyWay): [string, number][] {
  if (from === to) {
    return [];
  }
  const { jacks } = cablesNow(from.biz),
    up = switchesTo(jacks.get(from.id)),
    down = switchesTo(jacks.get(to.id)),
    hops: [string, number][] = [
      [cableHop(from.id, 'up'), from.link.port.mbps],
      [cableHop(to.id, 'down'), to.link.port.mbps],
    ];
  if (up.at(-1) !== undefined && up.at(-1)?.id === down.at(-1)?.id) {
    return hops;
  }
  const uplinks = (list: typeof up, way: traffic.Way): [string, number][] =>
    list.map((sw) => [uplinkHop(sw.id, way), sw.mbps]);
  return [
    ...hops,
    ...uplinks(up, 'up'),
    ...uplinks(down, 'down'),
    [ROUTER_HOP, routerByTier(from.routerTier)?.mbps ?? 0],
  ];
}

/** Blocks a tick, when so many copies run. */
export function copyRate(way: CopyWay, copies = 1): number {
  const { from, fromDrive, to, toDrive } = way,
    waits = [from.disks.get(fromDrive), to.disks.get(toDrive)].some((d) => (d?.queued ?? 0) > 0),
    mbps = Math.min(driveMbps(from, fromDrive), driveMbps(to, toDrive), ...hopsOf(way).map(([, speed]) => speed));
  return (mbps * COPY.share * (waits ? 0.5 : 1)) / 8 / COPY.mbPerBlock / copies;
}

/** What a copy at this speed takes of each hop, Mbit/s. */
export const loadOf = (way: CopyWay, rate: number): [string, number][] =>
  hopsOf(way).map(([hop]) => [hop, rate * COPY.mbPerBlock * 8]);
