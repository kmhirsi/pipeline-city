import type { JSX } from 'preact';
import { selected } from '@/app/hover';
import { cancelSwap, powerButton, sell } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import type { InventorySnap } from '@/worker/game/game';
import { SELL_RATE } from '../../sim/economy';
import { FitButton } from './own/FitButton';
import { waitsForOff } from './own/own';
import type * as own from './own/own';
import { keepFromTile } from './own/keepFromTile';

/** The place of a queued swap in the line; pressing it cancels the swap. */
export function TileQueue({ place, invId }: { place: number; invId: string | undefined }): JSX.Element {
  return (
    <button
      type="button"
      class="tqueue"
      data-cue="ui_back"
      aria-label={`Queued ${place}: loads when the job is done. Press to cancel`}
      title="Queued: loads when the job is done. Press to cancel."
      onPointerDown={keepFromTile}
      onClick={(e) => {
        keepFromTile(e);
        cancelSwap(invId);
      }}
    >
      {place === 1 ? 'NEXT' : `#${place}`} ✕
    </button>
  );
}

const worth = (items: readonly InventorySnap[]): number => items.reduce((sum, x) => sum + (x.sellPrice ?? 0), 0);

/** Sells these parts back in one press. */
function SellButton({
  items,
  word,
  name,
}: {
  items: readonly InventorySnap[];
  word: string;
  name: string;
}): JSX.Element {
  const price = fmtMoney(worth(items)),
    n = items.length,
    lost = `you lose ${Math.round((1 - SELL_RATE) * 100)}% of the price`;
  return (
    <button
      type="button"
      class="tsell"
      data-cue="ui_confirm"
      aria-label={`Sell ${n > 1 ? `${n} x ` : ''}${name} for ${price}`}
      title={`Sell ${n > 1 ? `all ${n}` : 'one'} back for ${price}: ${lost}. You can undo it.`}
      onPointerDown={keepFromTile}
      onClick={(e) => {
        keepFromTile(e);
        const [first, ...more] = items;
        if (first) {
          selected.value = null;
          sell(
            first.id,
            more.map((x) => x.id),
          );
        }
      }}
    >
      <span>{word}</span> {price}
    </button>
  );
}

/** What the stack brings: one of it, or all. The parts that wait for a swap are not for sale. Nothing in the sandbox. */
function TileSell({ items, name }: { items: readonly InventorySnap[]; name: string }): JSX.Element | null {
  if (worth(items) === 0) {
    return null;
  }
  return (
    <>
      <SellButton items={items.slice(-1)} word="Sell" name={name} />
      {items.length > 1 && <SellButton items={items} word={`Sell all ${items.length}`} name={name} />}
    </>
  );
}

/** Switches the server off, so that the part can go in: its Fit button stands here then. */
const OffButton = (): JSX.Element => (
  <button
    type="button"
    class="tfit primary"
    title="While the server runs, only drives, fans and power supplies go in. Switch it off, fit this, then boot it."
    onPointerDown={keepFromTile}
    onClick={(e) => {
      keepFromTile(e);
      powerButton();
    }}
  >
    Switch server off
  </button>
);

/** The presses of a tile: fit it (or switch the server off for it), sell one, sell all. */
export function TileActs(props: {
  plan: own.FitPlan | null;
  loose: readonly InventorySnap[];
  name: string;
}): JSX.Element {
  const { plan, loose, name } = props;
  return (
    <span class="tacts">
      {plan !== null && !plan.isDown && <FitButton plan={plan} kind="tfit" />}
      {loose.some((x) => waitsForOff(x)) && <OffButton />}
      <TileSell items={loose} name={name} />
    </span>
  );
}
