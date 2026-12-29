// The offers that are open now and not put away, each with what its two buttons do.
import { acceptOrder, ignoreContract } from '@/app/store';
import type { Snapshot } from '@/worker/protocol';
import { choosing, ignored } from './contractsState';
import { dataOffer, orderOffer } from './offers';
import type * as offers from './offers';

export interface OpenOffer {
  card: offers.OfferCard;
  /** Taking it asks for a drive first. */
  asks: boolean;
  take: () => void;
  drop: () => void;
}

const dataOffers = ({ contracts }: Snapshot): OpenOffer[] =>
  (contracts?.offers ?? []).map((o) => ({
    card: dataOffer(o, contracts?.drives),
    asks: true,
    take: () => {
      choosing.value = { offer: o.id };
    },
    drop: () => {
      ignoreContract(o.id);
    },
  }));

const orderOffers = (s: Snapshot): OpenOffer[] =>
  (s.orders?.offers ?? [])
    .filter((o) => !ignored.value.includes(o.id))
    .map((o) => ({
      card: orderOffer(o, s, s.orders?.active !== null),
      asks: false,
      take: () => {
        acceptOrder(o.id);
      },
      drop: () => {
        ignored.value = [...ignored.peek(), o.id];
      },
    }));

export const openOffers = (s: Snapshot): OpenOffer[] => [...dataOffers(s), ...orderOffers(s)];
