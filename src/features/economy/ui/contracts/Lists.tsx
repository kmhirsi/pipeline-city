// The lists of the Contracts page: what the player has taken, what is on offer, the rules that accept for him, and what the clients of single jobs expect.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/protocol';
import { AcceptForMe } from './AcceptForMe';
import { rowsNow } from './contractsState';
import { ExpectTable } from './ExpectTable';
import { OfferList } from './OfferList';
import { openOffers } from './openOffers';
import { RowList } from './RowList';

export const Lists = ({ s }: { s: Snapshot }): JSX.Element => (
  <>
    <RowList rows={rowsNow.value} />
    <OfferList offers={openOffers(s)} />
    {(s.contracts?.open === true || s.orders !== undefined) && <AcceptForMe s={s} />}
    <ExpectTable s={s} />
  </>
);
