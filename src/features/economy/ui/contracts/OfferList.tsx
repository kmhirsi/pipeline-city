// The offers that are open now: client orders and data to keep, side by side (offers.ts).
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { Token } from '@/features/jobs/ui/window/art';
import { showHolder } from '../progress/holder';
import type { OpenOffer } from './openOffers';
import { Facts } from './RowList';

function GetIt({ part }: { part: 'storage' | 'os' }): JSX.Element {
  return (
    <button
      type="button"
      class="k-btn sm"
      onClick={() => {
        showHolder(part);
      }}
    >
      {part === 'os' ? 'Get OS' : 'Get drive'}
    </button>
  );
}

function Offer({ offer: { card, asks, take, drop } }: { offer: OpenOffer }): JSX.Element {
  return (
    <article class="cx-offer">
      <header>
        <Token kind={card.kind} />
        <span class="cx-name">
          <b>{card.title}</b>
          <span>{card.sub}</span>
        </span>
        <strong>{card.pay}</strong>
      </header>
      <Facts facts={card.facts} />
      <footer>
        <button
          type="button"
          class={`k-btn sm${card.good ? ' primary' : ''}`}
          data-cue="ui_click"
          // (data that fits nowhere: the list of the drives says why for each)
          disabled={card.why !== null && !asks}
          onClick={take}
        >
          {asks ? 'Choose a drive' : 'Accept'}
        </button>
        {card.lacks && <GetIt part={card.lacks} />}
        <button type="button" class="k-btn sm" onClick={drop}>
          Ignore
        </button>
        <span class="left">
          <Icon name="clock" size={14} /> {card.left}
        </span>
      </footer>
    </article>
  );
}

export function OfferList({ offers }: { offers: readonly OpenOffer[] }): JSX.Element | null {
  return offers.length === 0 ? null : (
    <section class="cx-part" aria-label="Offers">
      <h3>
        Offers <small>Nothing happens if you ignore one</small>
      </h3>
      <div class="cx-offers">
        {offers.map((offer) => (
          <Offer key={offer.card.key} offer={offer} />
        ))}
      </div>
    </section>
  );
}
