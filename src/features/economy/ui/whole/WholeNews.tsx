// A whole machine was just bought or sold: the line over the next step says so, with the press that takes it back.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { undoDeal } from '@/app/commands';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import type { Snapshot } from '@/worker/protocol';
import { endDeal, oldDeal } from '../shop/own/dealClock';

type Deal = NonNullable<Snapshot['deal']>;

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

function Told({ deal: { kind, name, money, seq, kept = 0 }, free }: { deal: Deal; free: boolean }): JSX.Element {
  const sold = kind === 'sell';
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
        {free ? '' : `${sold ? '+' : '-'}${fmtMoney(money)}. `}
        {kept > 0 ? 'Its parts are in Parts.' : ''}
      </span>
      <button type="button" class="k-link" data-cue="ui_back" onClick={() => undoDeal()}>
        Undo
      </button>
    </div>
  );
}

export function WholeNews(): JSX.Element | null {
  const s = snapshot.value,
    deal = s?.deal;
  return s && deal?.whole === true && deal.seq !== oldDeal.value ? <Told deal={deal} free={s.sandbox} /> : null;
}
