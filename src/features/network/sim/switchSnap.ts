// The switches of the room in the snapshot (`rackNetTypes.ts`): each with its uplink, its ports and what is in them. Plain functions for `rackNetSnap.ts`.

import type { Game } from '@/worker/game/game';
import type * as cablingTypes from './cabling';
import type * as rackNetTypes from './rackNetTypes';
import { specOf, switchText, uplinkPorts } from './switches';
import type * as switches from './switches';
import { cableHop, uplinkHop } from './traffic';
import { UPLINK_PARTS } from './uplink';

export const round = (x: number): number => Math.round(x * 1000) / 1000;

interface Seen {
  g: Game;
  plan: cablingTypes.Cabling;
  sw: switches.NetSwitch;
}

/** How busy each port of a switch is: the uplink's, one for each machine, one for each controller and one for each switch that hangs on it. */
function portsOf({ g, plan, sw }: Seen): rackNetTypes.SnapPort[] {
  const { copper, cages } = specOf(sw),
    { biz } = g,
    ports = Array.from({ length: copper.ports + cages.ports }, (): rackNetTypes.SnapPort => ({ up: false, busy: 0 })),
    light = (at: number, busy: number, of: Omit<rackNetTypes.SnapPort, 'up' | 'busy'> = {}): void => {
      ports[at] = { up: sw.on, busy: sw.on ? round(busy) : 0, ...of };
    },
    uplink = ({ id }: switches.NetSwitch): number => {
      const { down, up } = biz.room.uplinks.of(id);
      return Math.max(down, up);
    };
  for (const at of uplinkPorts(sw)) {
    light(at, uplink(sw));
  }
  for (const other of plan.switches.filter((x) => x.above?.sw === sw)) {
    light(other.above?.port ?? 0, uplink(other), { switch: other.id });
  }
  for (const m of biz.machines) {
    const [jack, own] = [plan.jacks.get(m.id), plan.managed.get(m.id)];
    if (jack?.at === 'switch' && jack.sw === sw && m.lan !== null) {
      const hops = (['down', 'up'] as const).map((way) => biz.room.traffic?.hops.get(cableHop(m.id, way))?.used ?? 0);
      light(jack.port, Math.max(...hops) / jack.mbps, { machine: m.id });
      if (!m.powered) {
        ports[jack.port] = { up: false, busy: 0, machine: m.id }; // (its cable is in, and the port is dark)
      }
    }
    if (own?.at === 'switch' && own.sw === sw) {
      light(own.port, 0, { machine: m.id, managed: true });
    }
  }
  return ports;
}

export function switchSnap(g: Game, plan: cablingTypes.Cabling, sw: switches.NetSwitch): rackNetTypes.SnapSwitch {
  const { site, room } = g.biz,
    { above, ...plain } = sw,
    { down, up, full } = room.uplinks.of(sw.id),
    hops = (['down', 'up'] as const).map((way) => room.traffic?.hops.get(uplinkHop(sw.id, way))),
    gear = site.racks.where(sw.id)?.gear,
    offer = (part: keyof typeof UPLINK_PARTS) => ({
      price: g.cost(UPLINK_PARTS[part].price),
      block: gear ? g.uplinkBlock({ gear, part }, plan.router) : 'the small switch has one uplink',
    });
  return {
    ...plain,
    name: switchText(sw),
    above: above?.sw.id ?? null,
    down: round(down),
    up: round(up),
    full,
    held: hops.reduce((n, h) => n + (h?.held ?? 0), 0),
    queueMB: hops.reduce((n, h) => n + (h?.queueMB ?? 0), 0),
    ports: portsOf({ g, plan, sw }),
    offers: { cable: offer('cable'), modules: offer('modules') },
  };
}
