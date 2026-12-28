// The way from an offer of data that nothing can hold to the part that can: a second drive does as well as a better one.
import { snapshot } from '@/app/store';
import { openShopAt } from '@/core/ui/state';
import { goTo } from '@/features/jobs/ui/window/goTo';
import type { Snapshot } from '@/worker/game/types';
import { fits } from '../shop/choice/fit';
import { ladderFor } from '../shop/pickerLadder';

/** An SSD: a hard drive is too slow for most of them. */
const LEAST_TIER = 1;

/** The cheapest drive that the machine in view has a free place for, and that holds a client's data. */
function moreRoom(s: Snapshot): string | undefined {
  return ladderFor(s, 'storage')
    .filter((x) => x.state === 'ready' && x.tier >= LEAST_TIER && fits(s, x.specId))
    .toSorted((a, b) => (a.price ?? 0) - (b.price ?? 0))[0]?.specId;
}

export function showHolder(kind: 'storage' | 'os'): void {
  const s = snapshot.peek(),
    drive = s && kind === 'storage' ? moreRoom(s) : undefined;
  if (drive === undefined) {
    goTo({ goal: { to: 'shop', kind }, machine: null });
  } else {
    openShopAt(drive);
  }
}
