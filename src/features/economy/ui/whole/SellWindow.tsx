// How to sell a whole PC, a server or a rack (GAME.md "Selling a whole machine"): with all that is in it, or without its parts. What each one brings stands on its button.
import type { JSX } from 'preact';
import { sellWhole } from '@/app/commands';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { sellOpen } from '@/core/ui/state';
import { SmallWindow } from '../copy/SmallWindow';
import { PartArt } from '../shop/PartArt';
import { rackOfThing, sale, sellThing } from './sellState';
import type * as model from './saleModel';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window
import './whole.css';

const close = (): void => {
  sellOpen.value = false;
};

function sellIt(keep: boolean): void {
  const thing = sellThing.peek();
  if (thing) {
    sellWhole(thing, keep);
  }
  close();
}

interface Way {
  word: string;
  what: string;
  money: number;
  keep: boolean;
}

const Row = ({ way: { word, what, money, keep }, off }: { way: Way; off: boolean }): JSX.Element => (
  <button
    type="button"
    class="sw-way"
    data-cue="ui_confirm"
    data-keep={keep}
    disabled={off}
    onClick={() => {
      sellIt(keep);
    }}
  >
    <span>
      <b>{word}</b>
      <span>{what}</span>
    </span>
    <em>{snapshot.value?.sandbox === true ? '' : `+${fmtMoney(money)}`}</em>
  </button>
);

function waysOf({ all, shell, count, shellWords }: model.SaleCard): Way[] {
  const parts = count === 1 ? 'one part' : `${count} parts`;
  return count === 0
    ? [{ word: 'Sell it', what: `${shellWords}.`, money: shell, keep: false }]
    : [
        { word: 'Sell it with everything in it', what: `${shellWords}, and ${parts}.`, money: all, keep: false },
        { word: 'Sell it, keep the parts', what: `${shellWords}. The ${parts} go to Parts.`, money: shell, keep: true },
      ];
}

/** From a server to the rack that it stands in. */
function RackWay(): JSX.Element | null {
  const rack = rackOfThing.value;
  return rack ? (
    <button
      type="button"
      class="k-link sw-rack"
      data-cue="ui_click"
      onClick={() => {
        sellThing.value = { rack: rack.id };
      }}
    >
      Sell the whole rack
    </button>
  ) : null;
}

export function SellWindow(): JSX.Element | null {
  const card = sale.value;
  return (
    card && (
      <SmallWindow icon="dollar" title={`Sell ${card.name}`} sub="The shop pays most of the price." close={close}>
        <div class="sw-head">
          <PartArt id={card.art} size={96} />
          <p>
            {card.why === null ? (
              [...card.notes, 'You can take the sale back for some seconds.'].join(' ')
            ) : (
              <span class="sw-why">
                <Icon name="lock" size={14} /> Not now: {card.why}.
              </span>
            )}
          </p>
        </div>
        {waysOf(card).map((way) => (
          <Row key={way.word} way={way} off={card.why !== null} />
        ))}
        <RackWay />
      </SmallWindow>
    )
  );
}
