// The way to the shop for what the room does not have yet: its price, or the level that opens it.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import { openShopAt } from '@/core/ui/state';

export function ShopWay({ id }: { id: string }): JSX.Element | null {
  const offer = snapshot.value?.purchases.find((p) => p.id === id);
  if (!offer) {
    return null;
  }
  if (offer.locked) {
    return (
      <span class="rp-lock">
        <Icon name="lock" size={13} /> Opens at level {offer.locked.level}
      </span>
    );
  }
  return (
    <button
      type="button"
      class="k-btn sm"
      data-cue="ui_click"
      onClick={() => {
        openShopAt(id);
      }}
    >
      See it in the shop{offer.price > 0 && `, ${fmtMoney(offer.price)}`}
    </button>
  );
}
