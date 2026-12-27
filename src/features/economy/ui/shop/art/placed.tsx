import type { JSX } from 'preact';
import { getSiteOffer } from '@/features/site/sim/siteOffers';
import { RACK_OFFERS } from '../../../sim/machineOffers';
import { RackArt } from './rack';
import { RoomArt } from './room';

/** The drawing of what goes in the room and not in a machine: a rack, a server, a circuit, an air conditioner; null for an unknown one. */
export function placedArt(id: string): JSX.Element | null {
  const rack = RACK_OFFERS.find((o) => o.id === id);
  if (rack !== undefined) {
    return <RackArt offer={rack} />;
  }
  return getSiteOffer(id) === undefined ? null : <RoomArt id={id} />;
}
