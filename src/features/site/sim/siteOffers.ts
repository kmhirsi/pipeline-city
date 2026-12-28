// What the shop sells for the room itself. Data only: `shop.ts` sells it, `levelsTable.ts` says at which level (SITE.md "The shop").

import type { Site } from '@/worker/game/site/site';
import { AMBIENT_C } from '../../board/sim/specs';
import { AIR_UNITS, airUnit, isAirModel } from './airUnits';

export interface SiteOffer {
  id: string;
  name: string;
  price: number;
  description: string;
}

const WALL_CIRCUIT: SiteOffer = {
  id: 'circuit20',
  name: 'Wall circuit',
  price: 20_000,
  description:
    'An electrician puts an outlet on the back wall, with a 10 A breaker of its own: 1,840 W all day. It does not reach the desk. The main fuse of the flat has nothing left for a third one.',
};

/** For sale only while it is of use: `features/economy/sim/roomOffers.ts`. Its price and its level: PROGRESSION.md "The small switch". */
export const SMALL_SWITCH_OFFER: SiteOffer = {
  id: 'switch8',
  name: 'Small switch',
  price: 6000,
  description:
    'Eight network ports on the post of a shelf. One cable goes to the router or to the next switch, and the PCs that found no free jack go in the others.',
};

export const SITE_OFFERS: readonly SiteOffer[] = [WALL_CIRCUIT, ...AIR_UNITS, SMALL_SWITCH_OFFER];

export const getSiteOffer = (id: string): SiteOffer | undefined => SITE_OFFERS.find((o) => o.id === id);

const owned = (site: Site, { id }: SiteOffer): boolean =>
  id === WALL_CIRCUIT.id ? site.power.wallCircuit : site.climate.airCon?.model === id;

/** What the room does not have yet. It holds one air conditioner: another model takes its place. Each shelf can have a small switch. */
export const siteOffersFor = (site: Site): SiteOffer[] => SITE_OFFERS.filter((o) => !owned(site, o));

/** What goes back to the shop when this offer comes: the air conditioner that is there, for another one. */
export function replacedBy(site: Site, id: string): SiteOffer | null {
  const { airCon } = site.climate;
  return airCon && isAirModel(id) ? airUnit(airCon.model) : null;
}

/** Puts a paid offer in the room. Another air conditioner keeps the switch, the target and the circuit of the one before. */
export function deliverSite(site: Site, id: string): void {
  if (id === WALL_CIRCUIT.id) {
    site.power.wallCircuit = true;
  } else if (id === SMALL_SWITCH_OFFER.id) {
    site.small.spare++;
  } else if (isAirModel(id)) {
    const { power, climate } = site;
    const circuit = climate.airCon?.circuit ?? (power.wallCircuit ? 'rack' : 'room');
    const { on, targetC } = climate.airCon ?? { on: true, targetC: AMBIENT_C };
    climate.airCon = { model: id, on, targetC, circuit, coolingW: 0, drawW: 0 };
  }
}
