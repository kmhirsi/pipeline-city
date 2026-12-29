// What fits in a place, for the row that is open: worked out again only when something that it depends on changes.
import { useMemo } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/game/types';
import { fullRate } from './partsGain';
import { offersAt, offersKey } from './partsOffers';
import type * as offerTypes from './partsOffers';
import type { PlaceRow } from './partsRows';

export function useOffers(s: Snapshot, row: PlaceRow): offerTypes.Offers {
  const { inView, machines } = machinesView.value,
    rate = fullRate(machines.find((m) => m.id === inView)),
    key = offersKey(s, row, rate);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key has all that the offers depend on
  return useMemo(() => offersAt(s, row, rate), [key]);
}
