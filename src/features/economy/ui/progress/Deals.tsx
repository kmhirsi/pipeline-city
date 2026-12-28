// What clients offer besides single jobs, and what the player has taken: the Contracts and the Offers of the Jobs window. Client orders and cloud storage
// stand side by side; what a card says is in offerCards.ts. An offer that is ignored costs nothing.
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { acceptContract, acceptOrder, ignoreContract, stopOrder } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { KindArt, Token } from '@/features/jobs/ui/window/art';
import type { Snapshot } from '@/worker/game/types';
import { showHolder } from './holder';
import * as cards from './offerCards';
// oxlint-disable-next-line import/no-unassigned-import -- the toasts of the orders run from the start of the game
import './orderToasts';

/** The client orders that the player has put away: they stay on offer in the game until their time is over. */
const ignored = signal<readonly string[]>([]);
/** So many cards show at first. */
const ROW = 3;

const SAYS = { ok: 'check', slow: 'warn', no: 'lock', ask: 'help' } as const;

function Says({ says }: Pick<cards.Card, 'says'>): JSX.Element {
  return (
    <span class={`jw-says ${says.tone}`}>
      <Icon name={SAYS[says.tone]} size={15} /> {says.text}
    </span>
  );
}

function Left({ left }: Pick<cards.Card, 'left'>): JSX.Element {
  return (
    <span class="left">
      <Icon name="clock" size={14} /> {left} left
    </span>
  );
}

interface DriveProps extends Pick<cards.OfferCard, 'drives'> {
  value: string;
  onPick: (id: string) => void;
}

function DrivePick({ drives, value, onPick }: DriveProps): JSX.Element {
  return (
    <select
      class="jw-drive"
      aria-label="Which drive holds it"
      value={value}
      onChange={(e) => {
        onPick(e.currentTarget.value);
      }}
    >
      <option value="">Best drive</option>
      {drives.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  );
}

/** In place of Accept while the machine in view has nothing that can hold it: the way to a part that can. */
const Lacks = ({ kind }: { kind: NonNullable<cards.OfferCard['lacks']> }): JSX.Element => (
  <button
    type="button"
    class="k-btn sm"
    onClick={() => {
      showHolder(kind);
    }}
  >
    {kind === 'os' ? 'Get OS' : 'Get drive'}
  </button>
);

interface OfferProps {
  c: cards.OfferCard;
  take: (drive?: string) => void;
  drop: () => void;
}

function Offer({ c, take, drop }: OfferProps): JSX.Element {
  const [drive, setDrive] = useState('');
  return (
    <article class="jw-card" title={c.more}>
      <header class="jw-what">
        <Token kind={c.kind} />
        <span class="jw-name">
          <b>{c.title}</b>
          <span>{c.sub}</span>
        </span>
      </header>
      <div class="jw-pay">
        <strong>{c.pay}</strong>
        <Says says={c.says} />
      </div>
      {c.drives.length > 0 && <DrivePick drives={c.drives} value={drive} onPick={setDrive} />}
      <footer>
        {c.lacks ? (
          <Lacks kind={c.lacks} />
        ) : (
          <button
            type="button"
            class={`k-btn sm${c.says.tone === 'ok' ? ' primary' : ''}`}
            disabled={c.why !== null}
            onClick={() => {
              take(drive === '' ? undefined : drive);
            }}
          >
            Accept
          </button>
        )}
        <button type="button" class="k-btn sm" onClick={drop}>
          Ignore
        </button>
        <Left left={c.left} />
      </footer>
    </article>
  );
}

/** Every offer that is open now and not put away. */
function offersOf(s: Snapshot): OfferProps[] {
  const { orders, contracts } = s;
  return [
    ...(orders?.offers ?? [])
      .filter((o) => !ignored.value.includes(o.id))
      .map((o) => ({
        c: cards.orderOffer(o, s, orders?.active !== null),
        take: () => {
          acceptOrder(o.id);
        },
        drop: () => {
          ignored.value = [...ignored.peek(), o.id];
        },
      })),
    ...(contracts?.offers ?? []).map((o) => ({
      c: cards.dataOffer(o),
      take: (drive?: string) => {
        acceptContract(o.id, drive);
      },
      drop: () => {
        ignoreContract(o.id);
      },
    })),
  ];
}

export function Offers({ s }: { s: Snapshot }): JSX.Element | null {
  const [all, setAll] = useState(false),
    offers = offersOf(s),
    more = offers.length - ROW;
  if (offers.length === 0) {
    return null;
  }
  return (
    <section class="jw-offers" aria-label="Offers">
      <h3>
        Offers
        {more > 0 && (
          <button
            type="button"
            class="k-link"
            aria-expanded={all}
            onClick={() => {
              setAll(!all);
            }}
          >
            {all ? 'Fewer' : `${more} more`}
          </button>
        )}
      </h3>
      <div class="jw-cards">
        {(all ? offers : offers.slice(0, ROW)).map(({ c, take, drop }) => (
          <Offer key={c.key} c={c} take={take} drop={drop} />
        ))}
      </div>
    </section>
  );
}

function Deal({ c, stop }: { c: cards.RunningCard; stop?: () => void }): JSX.Element {
  return (
    <article class="jw-deal" title={c.more}>
      <KindArt kind={c.kind} />
      <span class="jw-name">
        <b>{c.title}</b>
        <span>{c.sub}</span>
      </span>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a drawn bar in the look of the window */}
      <i class="jw-bar" role="img" aria-label={`${Math.round(c.progress * 100)}% done`}>
        <u style={{ width: `${c.progress * 100}%` }} />
      </i>
      <Says says={c.says} />
      <strong>{c.pay}</strong>
      <Left left={c.left} />
      {stop && (
        <button type="button" class="k-btn sm" title="Give the order back: no bonus, no penalty" onClick={stop}>
          Stop
        </button>
      )}
    </article>
  );
}

/** What the player has taken on, with how far it is. */
export function Contracts({ s }: { s: Snapshot }): JSX.Element | null {
  const active = s.orders?.active,
    data = s.contracts?.active ?? [];
  if (!active && data.length === 0) {
    return null;
  }
  return (
    <section class="jw-deals" aria-label="Contracts">
      <h3>Contracts</h3>
      {active && (
        <Deal
          c={cards.orderRunning(active, s)}
          stop={() => {
            stopOrder();
          }}
        />
      )}
      {data.map((c) => (
        <Deal key={c.id} c={cards.dataRunning(c)} />
      ))}
    </section>
  );
}
