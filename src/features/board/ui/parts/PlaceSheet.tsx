// The open row of the Parts tab: what fits in the place, what each part changes, and the press that swaps it.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/types';
import { heatOfSnapshot } from '../../sim/heat/read';
import { Choices } from './OfferList';
import type { PlaceRow } from './partsRows';
import { OffFirst, PlaceWays } from './PlaceWays';
import { RadiatorMove } from './RadiatorMove';
import { useOffers } from './useOffers';

export function PlaceSheet({ s, row }: { s: Snapshot; row: PlaceRow }): JSX.Element {
  const offers = useOffers(s, row),
    from = heatOfSnapshot(s);
  return (
    <div class="mp-sheet">
      {row.kind === 'radiator' && row.dev && <RadiatorMove />}
      {offers.stays !== null && <p class="mp-warn">{offers.stays}.</p>}
      <OffFirst offers={offers} />
      <Choices at={{ row, now: from, airC: from.airC, offers }} />
      <PlaceWays s={s} row={row} offers={offers} />
    </div>
  );
}
