// A whole machine was just bought or sold: the line over the next step says so, with the press that takes it back. A copy that still needs a jack or clients gets the way
// to them too.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { purchase, snapshot, undoDeal } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { portsOpen } from '@/core/ui/state';
import type { Snapshot } from '@/worker/protocol';
import { endDeal, oldDeal } from '../shop/own/dealClock';
import { afterDeal, needsClients, needsSwitch } from './dealWords';
import type * as words from './dealWords';

type Deal = NonNullable<Snapshot['deal']>;

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const Link = ({ word, go }: { word: string; go: () => void }): JSX.Element => (
  <button type="button" class="k-link" data-cue="ui_click" onClick={go}>
    {word}
  </button>
);

/** The next step of a copy: a jack, then clients. */
function NextWay({ deal, now }: { deal: Deal; now: words.RoomNow }): JSX.Element | null {
  const small = needsSwitch(deal, now);
  if (small && !small.locked && small.affordable) {
    return (
      <Link
        word={`Buy a small switch ${fmtMoney(small.price)}`}
        go={() => {
          purchase(small.id);
        }}
      />
    );
  }
  return needsClients(deal, now) ? (
    <Link
      word="Give it clients"
      go={() => {
        portsOpen.value = true;
      }}
    />
  ) : null;
}

function Told({ deal, s }: { deal: Deal; s: Snapshot }): JSX.Element {
  const { kind, name, money, seq } = deal,
    sold = kind === 'sell',
    now = { machines: machinesView.value.machines, purchases: s.purchases };
  useEffect(() => endDeal(seq, true), [seq]);
  return (
    <div
      class="k-toast k-plate"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="check" size={15} />
      <b>
        {capital(name)} is {sold ? 'sold' : 'bought'}
      </b>
      <span>
        {s.sandbox ? '' : `${sold ? '+' : '-'}${fmtMoney(money)}. `}
        {afterDeal(deal, now)}
      </span>
      <NextWay deal={deal} now={now} />
      <button type="button" class="k-link" data-cue="ui_back" onClick={() => undoDeal()}>
        Undo
      </button>
    </div>
  );
}

export function WholeNews(): JSX.Element | null {
  const s = snapshot.value,
    deal = s?.deal;
  return s && deal?.whole === true && deal.seq !== oldDeal.value ? <Told deal={deal} s={s} /> : null;
}
