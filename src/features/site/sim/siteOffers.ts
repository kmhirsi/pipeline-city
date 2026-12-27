// What the shop sells for the room itself. Data only: `shop.ts` sells it, `levelsTable.ts` says at which level (SITE.md "The shop").

import type { Site } from '@/worker/game/site/site';
import { AMBIENT_C } from '../../board/sim/specs';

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

const AIR_CON: SiteOffer = {
  id: 'aircon1',
  name: 'Air conditioner',
  price: 25_000,
  description:
    'A split unit for the back wall. It moves up to 3,500 W of heat out of the room, and takes 1 W for each 3.7 W. Those watts come from your circuits.',
};

export const SITE_OFFERS: readonly SiteOffer[] = [WALL_CIRCUIT, AIR_CON];

export const getSiteOffer = (id: string): SiteOffer | undefined => SITE_OFFERS.find((o) => o.id === id);

const owned = (site: Site, { id }: SiteOffer): boolean =>
  id === WALL_CIRCUIT.id ? site.power.wallCircuit : site.climate.airCon !== null;

/** What the room does not have yet. */
export const siteOffersFor = (site: Site): SiteOffer[] => SITE_OFFERS.filter((o) => !owned(site, o));

/** Puts a paid offer in the room. */
export function deliverSite(site: Site, id: string): void {
  if (id === WALL_CIRCUIT.id) {
    site.power.wallCircuit = true;
  } else {
    const circuit = site.power.wallCircuit ? 'rack' : 'room';
    site.climate.airCon = { on: true, targetC: AMBIENT_C, circuit, coolingW: 0, drawW: 0 };
  }
}
