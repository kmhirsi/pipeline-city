// The line in the head of the shop and of Parts that tells what was just bought or sold, with the press that takes it back.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { undoDeal } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { shortName } from '../pickerText';
import { endDeal, oldDeal } from './dealClock';

type Deal = NonNullable<Snapshot['deal']>;

function Told({ deal, free }: { deal: Deal; free: boolean }): JSX.Element {
  const { kind, name, count, money, seq, whole } = deal,
    what = `${count > 1 ? `${count} x ` : ''}${shortName(name)}`;
  useEffect(() => endDeal(seq, whole), [seq, whole]);
  return (
    <output class="own-news">
      <Icon name="check" size={13} />
      <span>
        {kind === 'buy' ? 'Bought' : 'Sold'} {what}
        {free ? '' : ` for ${fmtMoney(money)}`}
      </span>
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_back"
        title={
          kind === 'buy'
            ? 'It goes back to the shop, and you get all the money back'
            : 'It comes back, and the money goes back'
        }
        onClick={() => {
          undoDeal();
        }}
      >
        <Icon name="undo" size={12} /> Undo
      </button>
    </output>
  );
}

export function DealNews({ s }: { s: Snapshot }): JSX.Element | null {
  const { deal } = s;
  return deal !== undefined && deal.seq !== oldDeal.value ? <Told deal={deal} free={s.sandbox} /> : null;
}
