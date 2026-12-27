// What the shop's filters and its comparison hold. Each visit, and each category, begins without them.
import { batch, signal } from '@preact/signals';
import type { BrandId } from '@/core/render/brands';

/** The one maker that the list shows; null: all. */
export const makerFilter = signal<BrandId | null>(null);
export const onlyFits = signal(false);
/** The parts that the short list leaves out are shown too. */
export const showAll = signal(false);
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
export function flipAll(): void {
  showAll.value = !showAll.value;
}

/** Another category: its parts have other makers, and are not compared with those of the last one. */
export function newCategory(): void {
  batch(() => {
    makerFilter.value = null;
    marked.value = [];
    comparing.value = false;
  });
}

/** The shop closes. */
export function newVisit(): void {
  batch(() => {
    newCategory();
    onlyFits.value = false;
    showAll.value = false;
  });
}
