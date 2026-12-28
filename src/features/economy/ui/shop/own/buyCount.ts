// How many the next press on Buy takes. Another part begins at one again, and so does the same part once it is bought.
import { signal } from '@preact/signals';

/** The sim takes no more in one order (`shop.ts`). */
const MOST = 99;

export const buyCount = signal(1);

export function setCount(n: number): void {
  buyCount.value = Math.min(MOST, Math.max(1, n));
}

/** The plus and minus keys of the shop. */
export function countKey(key: string): boolean {
  const step = key === '+' || key === '=' ? 1 : Number(key === '-') * -1;
  setCount(buyCount.value + step);
  return step !== 0;
}
