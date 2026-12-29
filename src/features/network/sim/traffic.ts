// What each transfer gets when there is a switch on its way (docs/SERVER_RACK.md "The network of the rack"). Every cable has a speed each
// way, and a transfer takes a part of each cable on its way. The transfers that share a full cable get the same part of it, and what they leave goes to the
// others: the slowest cable is shared out first, then the next one. The bytes that do not fit wait at that cable. Pure sums; nothing here is saved.

import type { Game } from '@/worker/game/game';
import type { Transfer } from '@/worker/game/internal';
import { cabling } from './cabling';
import type * as cablingTypes from './cabling';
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
  hops: readonly string[];
  transfers: readonly Transfer[];
  /** What each of them gets, Mbit/s. */
  each: number;
}

export interface Traffic {
  hops: ReadonlyMap<string, Hop>;
  /** What a transfer gets, Mbit/s (0: it does not move). */
  of: (t: Transfer) => number;
}

/** The router itself, for the data that goes from one machine to another. */
export const ROUTER_HOP = 'router';
const lineHop = (way: Way): string => `line:${way}`;
export const uplinkHop = (sw: number, way: Way): string => `uplink:${sw}:${way}`;
/** The cable of a machine: `down` is into it. */
export const cableHop = (machine: number, way: Way): string => `cable:${machine}:${way}`;

/** The switches between the router and a machine, the one of its own cable last. */
const switchesTo = (jack: cablingTypes.Jack | undefined): switches.NetSwitch[] =>
  jack?.at === 'switch' ? wayTo(jack.sw) : [];

/** Everything a transfer of `g` crosses between the client and the machine. */
const route = (g: Game, way: Way, jacks: Cabling['jacks']): string[] => [
  lineHop(way),
  ...switchesTo(jacks.get(g.id)).map((sw) => uplinkHop(sw.id, way)),
  cableHop(g.id, way),
  `disk:${g.id}:${way}`,
];

type Cabling = cablingTypes.Cabling;

const moving = (g: Game, way: Way): readonly Transfer[] =>
  way === 'down' ? g.downloads.filter((t) => t.flow?.moving === true) : g.activeUploads();

const flowsOf = ({ biz }: Game, jacks: Cabling['jacks']): Flow[] =>
  biz.machines
    .filter((m) => m.linkUsable)
    .flatMap((g) =>
      (['down', 'up'] as const).map((way) => ({
        g,
        hops: route(g, way, jacks),
        transfers: moving(g, way),
        each: 0,
      })),
    );

/** The speed of every hop there is. A machine's own drive and link limits come as a hop of their own (`disk`). */
function hopsOf(first: Game, { switches }: Cabling): Map<string, Hop> {
  const hops = new Map<string, Hop>();
  const add = (id: string, mbps: number): void => {
    hops.set(id, { mbps, used: first.biz.copies.get(id) ?? 0, held: 0, queueMB: 0 });
  };
  const routed = first.biz.copies.get(ROUTER_HOP) ?? 0;
  const { router, isp } = first.biz.machines.find((g) => g.linkUsable)?.link ?? first.link;
  add(lineHop('down'), router && isp ? Math.min(router.mbps - routed, isp.downMbps) : 0);
  add(lineHop('up'), router && isp ? Math.min(router.mbps - routed, isp.upMbps) : 0);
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

/** The room has cables between the router and the machines that several of them share: a switch that serves. */
export function hasFabric(first: Game): boolean {
  const { machines, room, site } = first.biz,
    pcs = machines.filter((g) => g.kind === 'pc').length;
  // (a PC or a server hangs on a switch: a few PCs all have a jack of the router)
  const hangs = pcs < machines.length || pcs >= (routerByTier(room.routerTier)?.ports ?? 0),
    inRacks = site.racks.list.some((r) => r.gear.some((g) => g.kind === 'switch'));
  return machines.length > 1 && hangs && (inRacks || site.small.at.size > 0);
}

/** What every transfer of the business gets now. */
export function trafficNow(first: Game): Traffic {
  const { biz } = first;
  const plan = cabling(biz);
  const hops = hopsOf(first, plan);
  const flows = flowsOf(first, plan.jacks);
  shareOut(flows, hops);
  const each = new Map(flows.flatMap((f) => f.transfers.map((t) => [t, f.each] as const)));
  return {
    hops,
    of: (t) => each.get(t) ?? 0,
  };
}
