// One more PC (GAME.md "The second PC"): the player chooses its parts, reads one price, buys it and gives it its place. A good set is filled in, so one press is enough.
import type { JSX } from 'preact';
import { fmtMoney } from '@/core/ui/logic';
import { newPcOpen } from '@/core/ui/state';
import { SmallWindow } from '../copy/SmallWindow';
import { PcBill } from './PcBill';
import { PcRows } from './PcRows';
import * as sheet from './sheet';
import * as view from './sheetView';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the sheet
import './newPc.css';

const close = (): void => {
  newPcOpen.value = false;
};

const SHOP = [
  ['best', 'Suggested'],
  ['low', 'Low price'],
  ['empty', 'Empty case'],
] as const;

function Tab({ of, name, price }: { of: view.Preset; name: string; price?: number }): JSX.Element {
  const on = view.preset.value === of;
  return (
    <button
      type="button"
      class={on ? 'on' : ''}
      aria-pressed={on}
      data-cue="ui_click"
      onClick={() => {
        sheet.choose(of);
      }}
    >
      {name}
      {price !== undefined && <i>{fmtMoney(price)}</i>}
    </button>
  );
}

/** Where to start from: a build of the shop, or a PC that the player has. */
const Presets = (): JSX.Element => (
  <div class="k-tabs np-tabs">
    {SHOP.map(([id, name]) => (
      <Tab key={id} of={id} name={name} price={view.presetPrices.value[id]} />
    ))}
    {sheet.likes.value.map((m) => (
      <Tab key={m.id} of={m.id} name={`Like ${m.name}`} />
    ))}
  </div>
);

export function NewPcWindow(): JSX.Element | null {
  const plan = newPcOpen.value ? view.plan.value : null;
  return (
    plan && (
      <SmallWindow
        icon="case"
        title="New PC"
        sub="Choose its parts. It comes built, and starts at the place that you give it."
        close={close}
        wide
      >
        <Presets />
        <div class="np-sheet">
          <PcRows />
          <PcBill plan={plan} />
        </div>
      </SmallWindow>
    )
  );
}
