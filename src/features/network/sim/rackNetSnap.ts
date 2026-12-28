// Game feature: the network of the rack in the snapshot (`rackNetTypes.ts`): nothing for a business that has no rack and no program to share its clients.
// `rackNetSnap` is a `Game` method (see game.ts). Re-exported from network.ts.

import type { Game } from '@/worker/game/game';
import { BALANCER } from './balancer';
import { cabling, uplinkPorts } from './cabling';
import type * as cablingTypes from './cabling';
import { controllerSnap } from './controller';
import { liveBalancer } from './dispatch';
import type * as rackNetTypes from './rackNetTypes';
import { RACK_SWITCH } from './rackswitch';
import { cableHop, uplinkHop } from './traffic';
import { UPLINK_PARTS } from './uplink';

const round = (x: number): number => Math.round(x * 1000) / 1000;

/** How busy each port of a switch is: the uplink's, one for each server and one for each controller. */
function portsOf(g: Game, plan: cablingTypes.Cabling, sw: cablingTypes.RackSwitch): rackNetTypes.SnapPort[] {
  const { copper, cages } = RACK_SWITCH,
    { biz } = g,
    meter = biz.room.uplinks.of(sw.id),
    ports = Array.from({ length: copper.ports + cages.ports }, (): rackNetTypes.SnapPort => ({ up: false, busy: 0 })),
    light = (at: number, busy: number, of: Omit<rackNetTypes.SnapPort, 'up' | 'busy'> = {}): void => {
      ports[at] = { up: sw.on, busy: sw.on ? round(busy) : 0, ...of };
    };
  for (const at of uplinkPorts(sw)) {
    light(at, Math.max(meter.down, meter.up));
  }
  for (const m of biz.machines) {
    const [jack, own] = [plan.jacks.get(m.id), plan.managed.get(m.id)];
    if (jack?.at === 'switch' && jack.sw === sw && m.powered && m.lan !== null) {
      const hops = (['down', 'up'] as const).map((way) => biz.room.traffic?.hops.get(cableHop(m.id, way))?.used ?? 0);
      light(jack.port, Math.max(...hops) / jack.mbps, { machine: m.id });
    }
    if (own?.at === 'switch' && own.sw === sw) {
      light(own.port, 0, { machine: m.id, managed: true });
    }
  }
  return ports;
}

function switchSnap(g: Game, plan: cablingTypes.Cabling, sw: cablingTypes.RackSwitch): rackNetTypes.SnapSwitch {
  const { site, room } = g.biz,
    { down, up, full } = room.uplinks.of(sw.id),
    hops = (['down', 'up'] as const).map((way) => room.traffic?.hops.get(uplinkHop(sw.id, way))),
    gear = site.racks.where(sw.id)?.gear,
    offer = (part: keyof typeof UPLINK_PARTS) => ({
      price: g.cost(UPLINK_PARTS[part].price),
      block: gear ? g.uplinkBlock({ gear, part }, plan.router) : null,
    });
  return {
    ...sw,
    down: round(down),
    up: round(up),
    full,
    held: hops.reduce((n, h) => n + (h?.held ?? 0), 0),
    queueMB: hops.reduce((n, h) => n + (h?.queueMB ?? 0), 0),
    ports: portsOf(g, plan, sw),
    offers: { cable: offer('cable'), modules: offer('modules') },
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
    how: balancer.how,
    groups: { ...balancer.groups },
    out: machines.filter((m) => balancer.isOut(m.id)).map((m) => m.id),
    open: balancer.load.open,
    most: BALANCER.connections,
    share: round(host?.balancerTime() ?? 0),
    blocks: Object.fromEntries(
      machines.flatMap((m) => {
        const block = m.balancerBlock();
        return block === null ? [] : [[m.id, block]];
      }),
    ),
  };
}

/** Nothing while the business has one machine and no rack: there is nothing to share or to manage. */
export function rackNetSnap(this: Game): { rackNet?: rackNetTypes.SnapRackNet } {
  const { machines, site } = this.biz;
  const balancer = machines.length > 1 ? balancerSnap(this) : null;
  if (site.racks.stands.size === 0 && balancer === null) {
    return {};
  }
  const plan = cabling(this.biz);
  return {
    rackNet: {
      router: plan.router,
      switches: plan.switches.map((sw) => switchSnap(this, plan, sw)),
      balancer,
      controllers: machines.filter((g) => g.kind === 'server').map((g) => controllerSnap(g, plan.managed.get(g.id))),
    },
  };
}
