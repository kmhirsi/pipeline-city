import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';

/** The bill in one line: the Machine drawer has all of it. */
export function BillLine(): JSX.Element | null {
  const s = snapshot.value;
  const bill = s?.bill;
  if (!s || !bill) {
    return null;
  }
  const next = bill.nextTick === null ? '' : `, and the bill comes in ${fmtTicks(bill.nextTick - s.baseTick)}`;
  return (
    <p class="rp-bill">
      <span>Power bill</span>
      <b class={bill.unpaid > 0 ? 'bad' : ''}>{fmtMoney(bill.unpaid > 0 ? bill.unpaid : bill.accruedCost)}</b>
      <span>{bill.unpaid > 0 ? 'not paid yet' : `since the last one${next}`}</span>
    </p>
  );
}
