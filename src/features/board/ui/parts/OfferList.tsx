// The parts that go in a place, in the open row of the Parts tab: what each one changes, and the press that swaps it.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { buyFit } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import type { Build } from '../../sim/heat/trial';
import { heatChanges } from './partsGain';
import type * as gainTypes from './partsGain';
import type { Offer, Offers } from './partsOffers';
import type { PlaceRow } from './partsRows';
import { useHeat } from './useHeat';

/** The better parts that show at first. */
const FIRST = 4;

/** The board and the case have no slot: the game finds their place. */
const isWhole = (id: string): boolean => id === 'board' || id === 'case';

function Changes({ list }: { list: readonly gainTypes.Change[] }): JSX.Element | null {
  return list.length === 0 ? null : (
    <ul class="mp-changes">
      {list.map((c) => (
        <li key={c.label} class={c.tone}>
          {c.label} <b>{c.text}</b>
        </li>
      ))}
    </ul>
  );
}

function priceWord({ owned, price }: Offer): string {
  if (owned) {
    return 'in Parts';
  }
  return price === null ? 'free' : fmtMoney(price);
}

interface At {
  row: PlaceRow;
  now: Build;
  airC: number;
  offers: Offers;
}

/** Why the press on this part is dead now, or undefined. */
function deadWhy({ stays, offFirst }: Offers, o: Offer): string | undefined {
  if (stays !== null) {
    return stays;
  }
  if (offFirst) {
    return 'Switch the server off first';
  }
  return o.poor ? `It costs ${fmtMoney(o.price ?? 0)}: more than you have` : undefined;
}

function OfferRow({ o, at }: { o: Offer; at: At }): JSX.Element {
  const { row, now, airC } = at,
    was = useHeat(now, airC),
    then = useHeat(o.build, airC),
    warm = was && then ? heatChanges(was, then) : [],
    verb = row.name === null ? 'fit' : 'swap',
    label = o.owned ? verb : `buy and ${verb}`,
    why = deadWhy(at.offers, o);
  return (
    <li class="mp-offer">
      <div>
        <b>{o.name}</b> <span class={o.poor ? 'mp-price poor' : 'mp-price'}>{priceWord(o)}</span>
        <Changes list={[...o.changes, ...warm]} />
        {then === null && was !== null && <p class="mp-warn">The power supply trips at full load.</p>}
        {o.notes.map((n) => (
          <p key={n} class="mp-warn">
            {n}
          </p>
        ))}
      </div>
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_confirm"
        disabled={why !== undefined}
        title={why ?? 'One press: it goes in after the job at work, and the machine starts by itself'}
        aria-label={`${label}: ${o.name}`}
        onClick={() => {
          buyFit(o.spec, isWhole(row.id) ? undefined : row.id);
        }}
      >
        {label}
      </button>
    </li>
  );
}

/** Parts under one press: closed at first. */
function More({ label, children }: { label: string; children: JSX.Element }): JSX.Element {
  const [open, setOpen] = useState(false);
  return open ? (
    children
  ) : (
    <button
      type="button"
      class="k-link mp-more"
      data-cue="ui_click"
      onClick={() => {
        setOpen(true);
      }}
    >
      {label}
    </button>
  );
}

const counted = (n: number, what: string): string => `${n} ${n === 1 ? 'part' : 'parts'} ${what}`;

function List({ list, at }: { list: readonly Offer[]; at: At }): JSX.Element {
  return (
    <ul class="mp-offers">
      {list.map((o) => (
        <OfferRow key={o.spec} o={o} at={at} />
      ))}
    </ul>
  );
}

export function Choices({ at }: { at: At }): JSX.Element {
  const { better, rest, hidden } = at.offers,
    more = better.slice(FIRST);
  return (
    <>
      {better.length === 0 ? (
        <p class="mp-say">
          {at.row.name === null ? 'Nothing that fits here is for sale yet.' : 'Nothing better fits here now.'}
        </p>
      ) : (
        <List list={better.slice(0, FIRST)} at={at} />
      )}
      {more.length > 0 && (
        <More label={counted(more.length, 'more')}>
          <List list={more} at={at} />
        </More>
      )}
      {rest.length > 0 && (
        <More label={counted(rest.length, 'of the same kind or lower')}>
          <List list={rest} at={at} />
        </More>
      )}
      {hidden.length > 0 && (
        <More label={`${counted(hidden.length, hidden.length === 1 ? 'does' : 'do')} not fit: show why`}>
          <ul class="mp-no">
            {hidden.map((h) => (
              <li key={h.spec}>
                <b>{h.name}</b> {h.why}
              </li>
            ))}
          </ul>
        </More>
      )}
    </>
  );
}
