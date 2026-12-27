// MOCK (docs/BRAND_CHOICE.md): what the shop's new row of filters and its comparison hold.
import { signal } from '@preact/signals';
import type { BrandId } from '@/core/render/brands';

/** The one maker that the list shows; null: all. */
export const makerFilter = signal<BrandId | null>(null);
export const onlyFits = signal(false);
export const showOlder = signal(false);
/** The parts that were marked to be compared, two at most. */
export const marked = signal<readonly string[]>([]);
export const comparing = signal(false);

/** Marks a part to be compared, or takes its mark away. A third one takes the place of the second. */
export function mark(specId: string): void {
  const now = marked.value;
  marked.value = now.includes(specId) ? now.filter((x) => x !== specId) : [...now.slice(0, 1), specId];
}

export function flipFits(): void {
  onlyFits.value = !onlyFits.value;
}
export function flipOlder(): void {
  showOlder.value = !showOlder.value;
}
