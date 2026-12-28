// One more machine like the one in view, as the page sees it: the same plan that the sim checks (`sim/copyPlan.ts`), from the snapshot.
import { computed } from '@preact/signals';
import { nameInView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { layoutOf } from '@/features/board/sim/buildspecs';
import type { Snapshot } from '@/worker/protocol';
import { planCopy } from '../../sim/copyPlan';
import type * as plans from '../../sim/copyPlan';

const planFor = (s: Snapshot): plans.CopyPlan =>
  planCopy({
    layout: layoutOf({ caseTier: s.caseTier, boardTier: s.boardTier, devices: s.devices, os: s.os?.tier ?? 0 }),
    purchases: s.purchases,
    parts: s.inventory.map((i) => i.spec),
    money: s.money,
  });

/** Null before a game. */
export const copyPlan = computed(() => (snapshot.value ? planFor(snapshot.value) : null));

/** The machine in view starts, and the shop sells one more of its kind at this level: before that nothing on the screen speaks of a copy. */
export const canCopy = computed(() => {
  const offer = copyPlan.value?.offer;
  return snapshot.value?.postBlocker === null && offer !== null && offer !== undefined && !offer.locked;
});

/** Where the parts of a line come from, in words: "1 from Parts, 2 to buy". */
export function fromWhere({ count, fromParts, buy, locked }: plans.CopyLine): string {
  if (locked !== null) {
    return `for sale from level ${locked}`;
  }
  const comes = count - fromParts - buy,
    all = [
      [comes, 'comes with it'],
      [fromParts, 'from Parts'],
      [buy, 'to buy'],
    ] as const,
    some = all.filter(([n]) => n > 0);
  return some.map(([n, words]) => (some.length > 1 ? `${n} ${words}` : words)).join(', ');
}

/** What must be bought stands first, then what lies in Parts, then what comes with the machine. */
export const inOrder = (lines: readonly plans.CopyLine[]): plans.CopyLine[] =>
  lines.toSorted((a, b) => b.price - a.price || b.fromParts - a.fromParts);

export const copyTitle = computed(() => `One more like ${nameInView.value}`);
