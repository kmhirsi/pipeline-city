// The thing that the player wants to sell whole: a PC, a server or a rack. SellWindow.tsx asks how.
import { batch, computed, signal } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import type * as choices from '@/app/placeChoices';
import { putBack } from '@/app/placeHand';
import { siteView } from '@/app/siteView';
import { sellOpen } from '@/core/ui/state';
import { saleOf } from './saleModel';

export const sellThing = signal<choices.Thing | null>(null);

/** Its card, while the window is open. */
export const sale = computed(() =>
  sellOpen.value && sellThing.value
    ? saleOf(sellThing.value, { machines: machinesView.value.machines, site: siteView.value ?? undefined })
    : null,
);

/** The rack that the server to sell stands in. */
export const rackOfThing = computed(() => {
  const thing = sellThing.value;
  return thing && 'machine' in thing
    ? machinesView.value.machines.find((m) => m.id === thing.machine)?.rack
    : undefined;
});

/** Asks how to sell it. What was in the hand goes back first. */
export function askSell(thing: choices.Thing): void {
  batch(() => {
    putBack();
    sellThing.value = thing;
    sellOpen.value = true;
  });
}
