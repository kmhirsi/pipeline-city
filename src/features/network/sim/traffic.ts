// What each transfer gets when there is a switch or a load balancer on its way (docs/SERVER_RACK.md "The network of the rack"). Every cable has a speed each
// way, and a transfer takes a part of each cable on its way. The transfers that share a full cable get the same part of it, and what they leave goes to the
// others: the slowest cable is shared out first, then the next one. The bytes that do not fit wait at that cable. Pure sums; nothing here is saved.

import type { Game } from '@/worker/game/game';
import type { Transfer } from '@/worker/game/internal';
import { cabling } from './cabling';
import type * as cablingTypes from './cabling';
import { viaOf } from './dispatch';
import { routerByTier } from './specs';
import { wayTo } from './switches';
import type * as switches from './switches';

export type Way = 'down' | 'up';

/** One direction of a cable, or of the internet line. */
export interface Hop {
  /** Mbit/s it can carry, and carries. */
  mbps: number;
  used: number;
  /** Transfers that this hop holds back, and the megabytes that they still have to send. */
  held: number;
  queueMB: number;
}

/** The transfers of one machine that take the same way at the same time. */
interface Flow {
  g: Game;
  /** The load balancer's machine, when they go through it. */
  via: Game | null;
  hops: readonly string[];
  transfers: readonly Transfer[];
  /** What each of them gets, Mbit/s. */
  each: number;
}

export interface Traffic {
  hops: ReadonlyMap<string, Hop>;
  /** What a transfer gets, Mbit/s (0: it does not move). */
  of: (t: Transfer) => number;
  /** Megabytes that the load balancer takes in this tick, both ways, and the part of them that it hands on to another machine. */
  balancedMB: number;
  passedMB: number;
}

export const lineHop = (way: Way): string => `line:${way}`;
export const uplinkHop = (sw: number, way: Way): string => `uplink:${sw}:${way}`;
/** The cable of a machine: `down` is into it. */
export const cableHop = (machine: number, way: Way): string => `cable:${machine}:${way}`;

const other = (way: Way): Way => (way === 'down' ? 'up' : 'down');

interface Leg {
  machine: number;
  way: Way;
  past?: number;
}

/** The switches between the router and a machine, the one of its own cable last. */
const switchesTo = (jack: cablingTypes.Jack | undefined): switches.NetSwitch[] =>
  jack?.at === 'switch' ? wayTo(jack.sw) : [];

/** The cables from the router to a machine (`down`) or back. `past`: without the uplinks of the first ones of its switches. */
const legs = (jack: cablingTypes.Jack | undefined, { machine, way, past = 0 }: Leg): string[] => [
  ...switchesTo(jack)
    .slice(past)
    .map((sw) => uplinkHop(sw.id, way)),
  cableHop(machine, way),
];

/** Everything a transfer of `g` crosses between the client and the machine. */
function route(g: Game, { way, via, jacks }: { way: Way; via: Game | null; jacks: Cabling['jacks'] }): string[] {
  const at = jacks.get(g.id);
  const disk = `disk:${g.id}:${way}`;
  if (via === null || via === g) {
    return [lineHop(way), ...legs(at, { machine: g.id, way }), disk];
  }
  // in to the balancer, out of it again, and on to the machine: the second part turns at the last switch that both have on their way
  const from = jacks.get(via.id),
    [a, b] = [switchesTo(from), switchesTo(at)],
    past = a.filter((sw, k) => sw === b[k]).length;
  return [
    lineHop(way),
    ...legs(from, { machine: via.id, way }),
    ...legs(from, { machine: via.id, way: other(way), past }),
    ...legs(at, { machine: g.id, way, past }),
    disk,
  ];
}

type Cabling = cablingTypes.Cabling;

const moving = (g: Game, way: Way): readonly Transfer[] =>
  way === 'down' ? g.downloads.filter((t) => t.flow?.moving === true) : g.activeUploads();

function flowsOf(first: Game, jacks: Cabling['jacks']): Flow[] {
  const { biz } = first;
  const flows: Flow[] = [];
  for (const g of biz.machines.filter((m) => m.linkUsable)) {
    for (const way of ['down', 'up'] as const) {
      const byVia = Map.groupBy(moving(g, way), (t) => viaOf(biz, t.key.cls));
      for (const [via, transfers] of byVia) {
        flows.push({ g, via, hops: route(g, { way, via, jacks }), transfers, each: 0 });
      }
    }
  }
  return flows;
}

/** The speed of every hop there is. A machine's own drive and link limits come as a hop of their own (`disk`). */
function hopsOf(first: Game, { switches }: Cabling): Map<string, Hop> {
  const hops = new Map<string, Hop>();
  const add = (id: string, mbps: number): void => {
    hops.set(id, { mbps, used: 0, held: 0, queueMB: 0 });
  };
  const { router, isp } = first.biz.machines.find((g) => g.linkUsable)?.link ?? first.link;
  add(lineHop('down'), router && isp ? Math.min(router.mbps, isp.downMbps) : 0);
  add(lineHop('up'), router && isp ? Math.min(router.mbps, isp.upMbps) : 0);
  for (const sw of switches) {
    add(uplinkHop(sw.id, 'down'), sw.on ? sw.mbps : 0);
    add(uplinkHop(sw.id, 'up'), sw.on ? sw.mbps : 0);
  }
  for (const g of first.biz.machines) {
    for (const way of ['down', 'up'] as const) {
      add(cableHop(g.id, way), g.link.port.mbps);
      add(`disk:${g.id}:${way}`, way === 'down' ? g.link.bw.downMbps : g.link.bw.upMbps);
    }
  }
  return hops;
}

const left = (t: Transfer): number => Math.max(0, t.totalMB - t.doneMB);

/** Shares every hop out, the tightest one first. */
function shareOut(flows: Flow[], hops: ReadonlyMap<string, Hop>): void {
  let open = flows.filter((f) => f.transfers.length > 0);
  while (open.length > 0) {
    let tight: { id: string; each: number } | null = null;
    for (const [id, hop] of hops) {
      const n = open.reduce((sum, f) => sum + (f.hops.includes(id) ? f.transfers.length : 0), 0);
      const each = Math.max(0, hop.mbps - hop.used) / n;
      if (n > 0 && (tight === null || each < tight.each)) {
        tight = { id, each };
      }
    }
    if (tight === null) {
      return;
    }
    const { id, each } = tight;
    for (const f of open.filter((x) => x.hops.includes(id))) {
      f.each = each;
      for (const h of f.hops) {
        const hop = hops.get(h);
        if (hop) {
          hop.used += each * f.transfers.length;
        }
      }
      const at = hops.get(id);
      if (at) {
        at.held += f.transfers.length;
        at.queueMB += f.transfers.reduce((sum, t) => sum + left(t), 0);
      }
    }
    open = open.filter((x) => !x.hops.includes(id));
  }
}

/** The room has cables between the router and the machines that several of them share: a switch that serves, or a group behind the load balancer. */
export function hasFabric(first: Game): boolean {
  const { machines, room, site } = first.biz,
    pcs = machines.filter((g) => g.kind === 'pc').length;
  // (a PC or a server hangs on a switch: a few PCs all have a jack of the router)
  const hangs = pcs < machines.length || pcs >= (routerByTier(room.routerTier)?.ports ?? 0),
    inRacks = site.racks.list.some((r) => r.gear.some((g) => g.kind === 'switch'));
  return (
    machines.length > 1 &&
    (Object.keys(room.balancer.groups).length > 0 || (hangs && (inRacks || site.small.at.size > 0)))
  );
}

const megabytes = (list: readonly Flow[]): number =>
  list.reduce((sum, f) => sum + (f.each * f.transfers.length) / 8, 0);

/** What every transfer of the business gets now. */
export function trafficNow(first: Game): Traffic {
  const { biz } = first;
  const plan = cabling(biz);
  const hops = hopsOf(first, plan);
  const flows = flowsOf(first, plan.jacks);
  shareOut(flows, hops);
  const each = new Map(flows.flatMap((f) => f.transfers.map((t) => [t, f.each] as const)));
  const through = flows.filter((f) => f.via !== null);
  return {
    hops,
    of: (t) => each.get(t) ?? 0,
    balancedMB: megabytes(through),
    passedMB: megabytes(through.filter((f) => f.via !== f.g)),
  };
}
