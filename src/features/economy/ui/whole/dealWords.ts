// What the line about a whole machine says after its price, and the one thing that a copy still needs. Pure.
import { SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import type { MachineSummary, Snapshot } from '@/worker/protocol';

type Deal = NonNullable<Snapshot['deal']>;
type Offer = Snapshot['purchases'][number];

export interface RoomNow {
  machines: readonly MachineSummary[];
  /** What the shop sells now. */
  purchases: readonly Offer[];
}

/** The machine that was bought: a copy has its own name, a bare one is not in the deal by name. */
const made = ({ kind, name }: Deal, { machines }: RoomNow): MachineSummary | undefined =>
  kind === 'buy' ? machines.find((m) => m.name === name) : undefined;

/** The small switch, while the machine has no free jack: the shop has it only then. */
export function needsSwitch(deal: Deal, now: RoomNow): Offer | undefined {
  const m = made(deal, now);
  return deal.off === undefined && m?.kind === 'pc' && m.place !== null && m.offline !== null
    ? now.purchases.find((o) => o.id === SMALL_SWITCH_OFFER.id)
    : undefined;
}

/** A PC that waits in Parts for its place. */
const waits = (deal: Deal, now: RoomNow): boolean => made(deal, now)?.place === null;

export function afterDeal(deal: Deal, now: RoomNow): string {
  if ((deal.kept ?? 0) > 0) {
    return 'Its parts are in Parts.';
  }
  if (waits(deal, now)) {
    return 'Choose its place.';
  }
  if (deal.off !== undefined) {
    return `It stays off: ${deal.off}.`;
  }
  if (needsSwitch(deal, now)) {
    return 'The router has no free jack for it.';
  }
  return made(deal, now)?.powered === true ? 'It works.' : '';
}

/** It works, and no client goes to it: without a load balancer the player says who does. */
export const needsClients = (deal: Deal, now: RoomNow): boolean =>
  now.machines.length > 1 &&
  deal.off === undefined &&
  !waits(deal, now) &&
  needsSwitch(deal, now) === undefined &&
  made(deal, now)?.clients.length === 0;
