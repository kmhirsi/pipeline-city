// Which parts the shelf shows: those that wait in Parts, or those that are fitted in the machine in view.
import { computed, effect, signal } from '@preact/signals';
import { selected } from '@/app/hover';
import { highlight } from '@/app/interaction';
import { fitTarget, inventoryKind, inventoryOpen } from '@/core/ui/state';

export type ShelfTab = 'spare' | 'fitted';

export const shelfTab = signal<ShelfTab>('spare');

/** The tutorial asks for a part of Parts. */
const asked = computed(() => highlight.value.some((x) => x.startsWith('inv:')));

/** The shelf opens at Parts, and so it does when a place in the machine asks for what fits it, or the tutorial for a part. */
effect(() => {
  if (!inventoryOpen.value || fitTarget.value !== null || asked.value) {
    shelfTab.value = 'spare';
  }
});

export function showTab(tab: ShelfTab): void {
  inventoryKind.value = null;
  fitTarget.value = null;
  selected.value = null;
  shelfTab.value = tab;
}
