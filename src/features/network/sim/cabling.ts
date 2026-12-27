// Where each network cable of the room ends (docs/SERVER_RACK.md "The network of the rack"). A PC has a jack of the router. A server hangs on the switch of its
// rack, and the switch hangs on the router by its uplink. With no switch a server needs a jack of the router for itself, and one more for its management
// controller. The router has few jacks: who comes too late has no cable. Plain facts, worked out again when asked; the speeds go to `traffic.ts`.

import { deviceSpec } from '../../board/sim';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import { inParts } from '../../site/sim/machines';
import { rackName } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import { RACK_SWITCH } from './rackswitch';
import { routerByTier } from './specs';

/** A switch that serves: the first one of its rack. Another one in the same rack is a spare, with no cable in it. */
export interface RackSwitch {
  /** Its gear id. */
  id: number;
  rack: racksTypes.RackId;
  /** It has power. */
  on: boolean;
  /** The cables of its uplink that found a jack in the router (two are joined to one), and the speed of all of them, Mbit/s each way. */
  links: number;
  mbps: number;
  /** The uplink runs in the 10 Gbit/s cages, not in a copper port. */
  fast: boolean;
}

/** The far end of a machine's network cable. */
export type Jack =
  | { at: 'router'; mbps: number }
  | { at: 'switch'; sw: RackSwitch; port: number; mbps: number }
  | { at: 'none'; reason: string };

export interface Cabling {
  switches: readonly RackSwitch[];
  /** The far end of each machine's cable, by the machine's id, and of the cable of each server's management controller. */
  jacks: ReadonlyMap<number, Jack>;
  managed: ReadonlyMap<number, Jack>;
  /** The router's jacks, and the ones in use. */
  router: { ports: number; used: number };
}

/** A bag of jacks that are not in use yet. */
class Free {
  constructor(private left: number) {}
  take(): boolean {
    return this.left > 0 && this.left-- > 0;
  }
  get rest(): number {
    return this.left;
  }
}

/** The numbers of the ports that an uplink takes: the first copper ports, or the last cages. The copper ports count first (`rackswitch.ts`). */
export const uplinkPorts = ({ links, fast }: RackSwitch): number[] => {
  const { copper, cages } = RACK_SWITCH;
  return Array.from({ length: links }, (_, k) => (fast ? copper.ports + cages.ports - 1 - k : k));
};

/** What is still free on a switch, and the number of its next copper port. */
interface Panel {
  sw: RackSwitch;
  copper: Free;
  cages: Free;
  next: number;
}

/** The switch of a rack has one cord, in strip A (features/site): dark, it carries nothing. */
const switchHasPower = ({ site: { power } }: Business, rack: racksTypes.RackId): boolean =>
  power.gives(rack, power.stripA(rack));

/** The switches that serve, each with its first cable in the router, then the second cables of the joined uplinks. */
function plugSwitches(biz: Business, router: { mbps: number; free: Free }): Panel[] {
  const { racks } = biz.site;
  const found = racks.list.flatMap(({ id: rack, place, gear: list }) => {
    const gear = list.toSorted((a, b) => b.unit - a.unit).find((g) => g.kind === 'switch');
    return gear && place !== null ? [{ rack, gear, links: router.free.take() ? 1 : 0 }] : [];
  });
  for (const f of found) {
    f.links += f.gear.links === 2 && f.links === 1 && router.free.take() ? 1 : 0;
  }
  return found.map(({ rack, gear, links }) => {
    const { copper, cages } = RACK_SWITCH,
      fast = gear.fast === true,
      each = Math.min(router.mbps, fast ? cages.mbps : copper.mbps),
      sw = { id: gear.id, rack, on: switchHasPower(biz, rack), links, mbps: links * each, fast };
    return {
      sw,
      copper: new Free(copper.ports - (fast ? 0 : links)),
      cages: new Free(cages.ports - (fast ? links : 0)),
      next: fast ? 0 : links,
    };
  });
}

/** The speed of the network card or board jack that the machine's cable is in, Mbit/s. */
function cardMbps(g: Game): number {
  const card = g.board.devices.find((d) => d.id === g.lan);
  const spec = card && deviceSpec(card);
  return spec && 'mbps' in spec && typeof spec.mbps === 'number' ? spec.mbps : 0;
}

const NO_JACK = 'the router has no free jack: a switch in the rack has one for each server';

/** The port of the switch that a cable gets: a cage for a card that is faster than copper (`card`, Mbit/s), while there is one. */
function switchJack(p: Panel, card: number): Jack {
  const { copper, cages } = RACK_SWITCH;
  if (p.sw.links === 0) {
    return { at: 'none', reason: 'the switch has no cable to the router: every jack of the router is in use' };
  }
  if (card > copper.mbps && p.cages.take()) {
    return { at: 'switch', sw: p.sw, port: copper.ports + p.cages.rest, mbps: cages.mbps };
  }
  return p.copper.take()
    ? { at: 'switch', sw: p.sw, port: p.next++, mbps: copper.mbps }
    : { at: 'none', reason: 'every port of the switch is in use' };
}

/** The switch that a server hangs on: the one of its own rack, else the other rack's. */
const panelFor = (biz: Business, panels: readonly Panel[], g: Game): Panel | undefined => {
  const rack = biz.site.racks.serverAt(g.id)?.rack;
  return panels.find((p) => p.sw.rack === rack) ?? panels[0];
};

export function cabling(biz: Business): Cabling {
  const spec = routerByTier(biz.room.routerTier);
  const router = { mbps: spec?.mbps ?? 0, free: new Free(spec?.ports ?? 0) };
  const jacks = new Map<number, Jack>();
  const direct = (): Jack =>
    router.free.take() ? { at: 'router', mbps: router.mbps } : { at: 'none', reason: NO_JACK };
  const here = biz.machines.filter((m) => !inParts(m));
  const stored: Jack = { at: 'none', reason: 'it is in Parts' };
  for (const g of here.filter((m) => m.kind === 'pc')) {
    jacks.set(g.id, direct());
  }
  const panels = plugSwitches(biz, router);
  const servers = here.filter((m) => m.kind === 'server');
  for (const g of servers) {
    const panel = panelFor(biz, panels, g);
    jacks.set(g.id, panel ? switchJack(panel, cardMbps(g)) : direct());
  }
  // (the controllers come last: a client is worth more than a remote hand)
  const managed = new Map<number, Jack>();
  for (const g of servers) {
    const panel = panelFor(biz, panels, g);
    managed.set(g.id, panel ? switchJack(panel, 0) : direct());
  }
  const ports = spec?.ports ?? 0;
  for (const g of biz.machines.filter((m) => !here.includes(m))) {
    jacks.set(g.id, stored);
    managed.set(g.id, stored);
  }
  return { switches: panels.map((p) => p.sw), jacks, managed, router: { ports, used: ports - router.free.rest } };
}

/** Why the jack of a server carries nothing now, or null. */
export function jackFault(jack: Jack | undefined): string | null {
  if (jack?.at === 'none') {
    return jack.reason;
  }
  return jack?.at === 'switch' && !jack.sw.on ? `the switch in the ${rackName(jack.sw.rack)} has no power` : null;
}
