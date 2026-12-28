// The offer after a swap: the part that came out lies in Parts, and one press sells it.
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { sell } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import type { Snapshot } from '@/worker/game/game';
import { shortName } from '../pickerText';
import { DealNews } from './DealNews';

/** The last parts that the player keeps: they are not offered again. */
const kept = signal('');

/** The parts that a swap just put in Parts, those that are worth money. */
function offered(s: Snapshot): Snapshot['inventory'] {
  const { cameOut = [] } = s;
  return cameOut.join(' ') === kept.value
    ? []
    : s.inventory.filter((x) => cameOut.includes(x.id) && (x.sellPrice ?? 0) > 0);
}

/** What just happened to the player's parts: what came out, or else what was bought or sold. */
export function PartsNews({ s }: { s: Snapshot }): JSX.Element | null {
  const parts = offered(s),
    [first, ...more] = parts;
  if (first === undefined) {
    return <DealNews s={s} />;
  }
  const value = parts.reduce((sum, x) => sum + (x.sellPrice ?? 0), 0);
  return (
    <output class="own-news">
      <Icon name="box" size={13} />
      <span>
        {shortName(first.name)}
        {more.length > 0 ? ` and ${more.length} more` : ''} came out
      </span>
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_confirm"
        onClick={() => {
          sell(
            first.id,
            more.map((x) => x.id),
          );
        }}
      >
        Sell {fmtMoney(value)}
      </button>
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_click"
        title="It stays in Parts"
        onClick={() => {
          kept.value = (s.cameOut ?? []).join(' ');
        }}
      >
        Keep
      </button>
    </output>
  );
}
