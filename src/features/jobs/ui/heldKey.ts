// The key the player picked in the heap's list while another key is in the port. It is plugged when the port is free, and dropped if it goes away.
import { effect, signal } from '@preact/signals';
import { inView } from '@/app/machinesView';
import { plugKey, snapshot } from '@/app/store';

/** The picked key's id; null: no pick waits. */
export const heldKey = signal<number | null>(null);

/** A click on a row: the key goes in now, or waits for the port. */
export function pickKey(id: number): void {
  if (snapshot.peek()?.plugged) {
    heldKey.value = id;
  } else {
    heldKey.value = null;
    plugKey(id);
  }
}

// (the pick was for the port of the machine that was in view)
inView.subscribe(() => {
  heldKey.value = null;
});

effect(() => {
  const s = snapshot.value,
    id = heldKey.peek();
  if (id === null) {
    return;
  }
  if (s?.tray.some((k) => k.id === id && k.runnable) !== true) {
    heldKey.value = null;
  } else if (!s.plugged) {
    heldKey.value = null;
    plugKey(id);
  }
});
