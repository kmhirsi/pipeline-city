// Where each network cable of the room ends (docs/SERVER_RACK.md "The network of the rack"). A PC has a jack of the router while there is one, then a port of the
// nearest switch. A server hangs on the switch of its rack. A switch hangs on the router by its uplink, or on another switch when the router is full. With no switch
// a server needs a jack of the router for itself, and one more for its management controller. Plain facts, worked out again when asked; the speeds go to `traffic.ts`.

import { deviceSpec } from '../../board/sim';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import { shelfOf } from '@/worker/game/site/places';
import type * as places from '@/worker/game/site/places';
import { inParts } from '../../site/sim/machines';
import { apart, ROUTER } from './near';
import { routerByTier } from './specs';
import { Free, nearest, panelsOf, switchText, wayMbps, wayTo } from './switches';
import type * as switches from './switches';

/** The far end of a machine's network cable. */
export type Jack =
  | { at: 'router'; mbps: number }
  | { at: 'switch'; sw: switches.NetSwitch; port: number; mbps: number }
  | { at: 'none'; reason: string };

export interface Cabling {
  switches: readonly switches.NetSwitch[];
  /** The far end of each machine's cable, by the machine's id, and of the cable of each server's management controller. */
  jacks: ReadonlyMap<number, Jack>;
  managed: ReadonlyMap<number, Jack>;
  /** The router's jacks, and the ones in use. */
  router: { ports: number; used: number };
}

const none = (reason: string): Jack => ({ at: 'none', reason });
const NO_JACK = 'the router has no free jack: a switch in the rack has one for each server';
const NO_JACK_PC = 'the router has no free jack: a small switch on a shelf has one for each PC';
const NO_UPLINK = 'the switch has no cable to the router: every jack of the router is in use';
const ALL_TAKEN = 'every port of the switch is in use';

/** The speed of the network card or board jack that the machine's cable is in, Mbit/s. */
function cardMbps(g: Game): number {
  const card = g.board.devices.find((d) => d.id === g.lan);
  const spec = card && deviceSpec(card);
  return spec && 'mbps' in spec && typeof spec.mbps === 'number' ? spec.mbps : 0;
}

/** The port of the switch that a cable gets. */
function switchJack(p: switches.Panel, card: number): Jack {
  const jack = p.sw.links === 0 ? null : p.jack(card);
  return jack ? { at: 'switch', sw: p.sw, ...jack } : none(p.sw.links === 0 ? NO_UPLINK : ALL_TAKEN);
}

/** The PCs in the order in which they take the router's jacks: the nearest first, and last the ones that have a switch on their own shelf. */
function pcsInTurn({ site: { small } }: Business, pcs: readonly Game[]): Game[] {
  const onShelf = ({ place }: Game): number => {
    const shelf = shelfOf(place);
    return shelf !== null && small.at.has(shelf) ? 1 : 0;
  };
  return pcs.toSorted((a, b) => onShelf(a) - onShelf(b) || apart(a.place, ROUTER) - apart(b.place, ROUTER));
}

/** The uplinks. One switch comes before every PC: with it, all that does not fit in the router has a place. */
function plugIn(panels: readonly switches.Panel[], router: switches.Jacks, pcs: () => void): void {
  panels[0]?.toRouter(router);
  pcs();
  for (const p of panels) {
    p.toRouter(router);
  }
  for (const p of panels) {
    p.again(router);
  }
  for (const p of panels.filter((x) => x.sw.links === 0)) {
    const above = nearest(panels, p.place);
    if (above) {
      p.on(above);
    }
  }
}

/** The switch that a server hangs on: the one of its own rack, else the nearest one. */
function panelFor(biz: Business, panels: readonly switches.Panel[], g: Game): switches.Panel | undefined {
  const { racks } = biz.site,
    at = racks.serverAt(g.id),
    own = at ? panels.find((p) => p.sw.rack === at.rack) : undefined,
    place = at ? (racks.stands.get(at.rack)?.place ?? null) : null;
  return own ?? nearest(panels, place) ?? panels[0];
}

export function cabling(biz: Business): Cabling {
  const spec = routerByTier(biz.room.routerTier),
    router = { mbps: spec?.mbps ?? 0, free: new Free(spec?.ports ?? 0) },
    jacks = new Map<number, Jack>(),
    managed = new Map<number, Jack>();
  const direct = (): Jack | null => (router.free.take() ? { at: 'router', mbps: router.mbps } : null);
  const here = biz.machines.filter((m) => !inParts(m)),
    servers = here.filter((m) => m.kind === 'server'),
    panels = panelsOf(biz);
  const late: Game[] = [];
  plugIn(panels, router, () => {
    for (const g of pcsInTurn(
      biz,
      here.filter((m) => m.kind === 'pc'),
    )) {
      const jack = direct();
      if (jack) {
        jacks.set(g.id, jack);
      } else {
        late.push(g);
      }
    }
  });
  const cable = (from: places.PlaceId | null, card: number): Jack | null => {
    const p = nearest(panels, from);
    return p ? switchJack(p, card) : null;
  };
  for (const g of late) {
    jacks.set(
      g.id,
      cable(g.place, cardMbps(g)) ?? none(panels.length > 0 ? 'every port of the switches is in use' : NO_JACK_PC),
    );
  }
  for (const g of servers) {
    const p = panelFor(biz, panels, g);
    jacks.set(g.id, p ? switchJack(p, cardMbps(g)) : (direct() ?? none(NO_JACK)));
  }
  // (the controllers come last: a client is worth more than a remote hand)
  for (const g of servers) {
    const p = panelFor(biz, panels, g);
    managed.set(g.id, p ? switchJack(p, 0) : (direct() ?? none(NO_JACK)));
  }
  const ports = spec?.ports ?? 0;
  for (const g of biz.machines.filter((m) => !here.includes(m))) {
    jacks.set(g.id, none('it is in Parts'));
    managed.set(g.id, none('it is in Parts'));
  }
  return { switches: panels.map((p) => p.sw), jacks, managed, router: { ports, used: ports - router.free.rest } };
}

/** The cables as they are now: worked out once while a message is made. */
export const cablesNow = (biz: Business): Cabling => biz.facts.once('cables', () => cabling(biz));

/** What the switches on the way of this cable can carry together, Mbit/s; undefined: there is none. */
export const uplinkOf = (jack: Jack | undefined): number | undefined =>
  jack?.at === 'switch' ? wayMbps(jack.sw) : undefined;

/** Why the jack of a machine carries nothing now, or null. */
export function jackFault(jack: Jack | undefined): string | null {
  if (jack?.at === 'none') {
    return jack.reason;
  }
  const dark = jack?.at === 'switch' ? wayTo(jack.sw).find((s) => !s.on) : undefined;
  return dark ? `the ${switchText(dark)} has no power` : null;
}
