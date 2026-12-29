// The way from an alert or a hint to the part of the Shop that ends it.
import { selected } from '@/app/hover';
import { openShopAt } from '@/core/ui/state';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import { helpFor } from '@/features/economy/ui/progress/next/partNext';
import { ladderFor, nextUpgrade } from '@/features/economy/ui/shop/pickerLadder';
import type { Snapshot } from '@/worker/game/game';

/** The Shop at the next part of a kind; at the top tier there is nothing to buy, and the card of the part says so. */
export const shopFor =
  (kind: PickerKind, card: string): ((s: Snapshot) => void) =>
  (s) => {
    // (a part that a later level sells is no fix)
    const next =
      helpFor(s, kind)?.part ??
      nextUpgrade(ladderFor(s, kind).filter((r) => r.state !== 'level' && r.state !== 'locked'));
    if (next === undefined) {
      selected.value = card;
    } else {
      openShopAt(next.specId);
    }
  };
