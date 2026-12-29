// What the shop, the money and Parts have for a new PC, while its sheet is open.
import { computed } from '@preact/signals';
import { snapshot } from '@/app/store';
import { newPcOpen } from '@/core/ui/state';
import type { Snapshot } from '@/worker/protocol';
import type { planCopy } from '../../sim/copyPlan';

type Stock = Omit<Parameters<typeof planCopy>[0], 'layout'>;

const stockOf = ({ purchases, inventory, money }: Snapshot): Stock => ({
  purchases,
  parts: inventory.map((i) => i.spec),
  money,
});

/** The last one, and what it says: the next one that says the same is not a new one, so the sheet is not worked out with each snapshot. */
let last: { key: string; stock: Stock } | null = null;

export const stock = computed<Stock | null>(() => {
  const s = newPcOpen.value ? snapshot.value : null;
  if (s === null) {
    return null;
  }
  const next = stockOf(s),
    key = JSON.stringify(next);
  last = last?.key === key ? last : { key, stock: next };
  return last.stock;
});
