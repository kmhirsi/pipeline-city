// The way to sell the machine in view, in the foot of the Machine drawer. Not for the first PC, which stays.
import type { JSX } from 'preact';
import { inView, machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { askSell } from './sellState';

/** `before` runs first: on a phone the drawer would lie over the window. */
export function SellFootButton({ before }: { before: () => void }): JSX.Element | null {
  const { machines } = machinesView.value,
    id = inView.value;
  return id === machines[0]?.id || machines.length < 2 ? null : (
    <button
      type="button"
      class="k-btn"
      data-cue="ui_click"
      title="Sell it whole, or sell it and keep its parts"
      onClick={() => {
        before();
        askSell({ machine: id });
      }}
    >
      <Icon name="dollar" size={15} />
      Sell
    </button>
  );
}
