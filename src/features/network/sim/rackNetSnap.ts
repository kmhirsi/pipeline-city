// Game feature: the network of the room in the snapshot (`rackNetTypes.ts`): nothing for a business that has no switch, no rack and no program to share its clients.
// `rackNetSnap` is a `Game` method (see game.ts). Re-exported from network.ts.

import type { Game } from '@/worker/game/game';
import { BALANCER } from './balancer';
import type * as balancerTypes from './balancer';
import { cablesNow } from './cabling';
import { controllerSnap } from './controller';
import { liveBalancer, placesOn } from './balancerDesk';
import type * as rackNetTypes from './rackNetTypes';
import { round, switchSnap } from './switchSnap';

/** What the app did in the last minute. */
function minuteOf({ sent, saved }: balancerTypes.Balancer): rackNetTypes.SnapBalancer['minute'] {
  const to: Record<number, number> = {};
  for (const { machine } of sent) {
    to[machine] = (to[machine] ?? 0) + 1;
  }
  return {
    sent: to,
    sooner: sent.length === 0 ? 0 : round(sent.reduce((sum, s) => sum + s.sooner, 0) / sent.length),
    saved: saved.reduce((sum, s) => sum + s.jobs, 0),
  };
}

function balancerSnap(g: Game): rackNetTypes.SnapBalancer | null {
  const { balancer } = g.biz.room,
    { machines } = g.biz;
  if (!balancer.owned && !g.sandbox && g.cfg.levelGating && g.level < BALANCER.level) {
    return null;
  }
  const host = g.biz.machine(balancer.machine ?? 0);
  return {
    owned: balancer.owned,
    price: g.cost(BALANCER.price),
    machine: balancer.machine,
    live: liveBalancer(g.biz) !== null,
    off: balancer.off,
    how: balancer.how,
    groups: { ...g.biz.room.groups },
    out: machines.filter((m) => balancer.isOut(m.id)).map((m) => m.id),
    open: balancer.open,
    most: (host && placesOn(host)) ?? 0,
    share: round(host?.balancerTime() ?? 0),
    ramBytes: host?.balancerRam() ?? 0,
    minute: minuteOf(balancer),
    blocks: Object.fromEntries(
      machines.flatMap((m) => {
        const block = m.balancerBlock();
        return block === null ? [] : [[m.id, block]];
      }),
    ),
  };
}

/** Nothing while the business has one machine, no rack, no switch and no load balancer: there is nothing to share or to manage. */
export function rackNetSnap(this: Game): { rackNet?: rackNetTypes.SnapRackNet } {
  const { machines, site } = this.biz;
  const balancer = machines.length > 1 || this.biz.room.balancer.owned ? balancerSnap(this) : null;
  if (site.racks.stands.size === 0 && site.small.at.size === 0 && balancer === null) {
    return {};
  }
  const plan = cablesNow(this.biz);
  return {
    rackNet: {
      router: plan.router,
      switches: plan.switches.map((sw) => switchSnap(this, plan, sw)),
      balancer,
      controllers: machines.filter((g) => g.kind === 'server').map((g) => controllerSnap(g, plan.managed.get(g.id))),
    },
  };
}
