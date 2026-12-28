// The shop's box for the part in view: how many the player has, how many he takes, what it costs and leaves, and then the press that fits them.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { purchase } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import type { Snapshot } from '@/worker/game/game';
import { lockOf } from '../../progress/levelui';
import { buyCount, setCount } from './buyCount';
import { Closed } from './Closed';
import { FitLine } from './FitLine';
import * as own from './own';

const QUICK = [1, 2, 4];

/** A number to take at one press. */
function Take({ n, title, children }: { n: number; title: string; children: ComponentChildren }): JSX.Element {
  const on = buyCount.value === n;
  return (
    <button
      type="button"
      class={on ? 'on' : ''}
      aria-pressed={on}
      title={title}
      onClick={() => {
        setCount(n);
      }}
    >
      {children}
    </button>
  );
}

/** One less, or one more. */
function Step({ by, children }: { by: 1 | -1; children: string }): JSX.Element {
  const title = by === 1 ? 'One more (+)' : 'One less (-)';
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      disabled={buyCount.value + by < 1}
      onClick={() => {
        setCount(buyCount.value + by);
      }}
    >
      {children}
    </button>
  );
}

/** How many: less and more by one, the usual numbers, and as many as the machine has free places for. */
function HowMany({ open, name }: { open: number; name: string }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="bb-many" role="group" aria-label={`How many of ${name}`}>
      <div class="k-seg">
        <Step by={-1}>−</Step>
        <output class="bb-n" aria-live="polite">
          {buyCount.value}
        </output>
        <Step by={1}>+</Step>
      </div>
      <div class="k-seg">
        {QUICK.map((x) => (
          <Take key={x} n={x} title={`Take ${x}`}>
            {x}
          </Take>
        ))}
      </div>
      {open > 1 && (
        <div class="k-seg">
          <Take n={open} title="One for each free place of the machine">
            Fill {open} free places
          </Take>
        </div>
      )}
    </div>
  );
}

/** The button that buys them, with what is left after it, or what is missing. */
function BuyLine({
  s,
  offer,
  main,
}: {
  s: Snapshot;
  offer: Snapshot['purchases'][number];
  main: boolean;
}): JSX.Element {
  const n = buyCount.value,
    total = offer.price * n,
    left = s.money - total,
    can = s.sandbox || left >= 0;
  return (
    <div class="bb-line">
      <button
        type="button"
        class={`k-btn ${main && can ? 'primary' : ''}`}
        data-cue="ui_confirm"
        disabled={!can}
        onClick={() => {
          purchase(offer.id, n);
          setCount(1);
        }}
      >
        Buy {n > 1 ? `${n} ` : ''}· {s.sandbox ? 'free' : fmtMoney(total)}
      </button>
      {!s.sandbox && (
        <span class={can ? 'mute' : 'bb-short'}>
          {can ? `leaves ${fmtMoney(left)}` : `${fmtMoney(-left)} too dear`}
        </span>
      )}
    </div>
  );
}

export function BuyBox({ s, specId }: { s: Snapshot; specId: string }): JSX.Element {
  const { fitted, spare, open } = own.ownOf(s, specId),
    offer = s.purchases.find((p) => p.id === specId),
    isSold = offer !== undefined && offer.later !== true && (offer.blocked ?? '') === '' && !lockOf(s, specId, offer),
    words = own.ownWords(fitted, spare.length);
  useEffect(() => {
    setCount(1);
  }, [specId]);
  return (
    <section class="buybox" aria-label="Buy and fit">
      <p class="bb-own">{words === '' ? 'You have none' : words}</p>
      <FitLine s={s} spare={spare} />
      {isSold && offer.kind !== 'isp' && <HowMany open={open} name={offer.name} />}
      {isSold ? (
        <BuyLine s={s} offer={offer} main={spare.length === 0 && (fitted === 0 || open > 0)} />
      ) : (
        <Closed s={s} offer={offer} isPlan={fitted > 0 && specId.startsWith('isp')} />
      )}
    </section>
  );
}
