// The Status overlay: the tag over the PC and the list of the USB keys (docs/UI.md "Status overlay"). It is on by default and kept per viewer. It does
// not exclude the Power, Airflow and Network overlays (`hover.ts`): it waits while one of them is on.

import { signal } from '@preact/signals';

const KEY = 'pipeline-city.statusOverlay';

const readOn = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

/** Whether the player wants the Status overlay. The S key and the switch in the Overlay group toggle it. */
export const statusOverlay = signal(readOn());

export function toggleStatusOverlay(): void {
  statusOverlay.value = !statusOverlay.value;
  try {
    localStorage.setItem(KEY, statusOverlay.value ? 'on' : 'off');
  } catch {
    /* storage blocked: the choice lasts for the session */
  }
}

/** The list of the USB keys is open: the pointer's tooltip on the heap would say the same twice. The list WRITES, the tooltip READS. */
export const keyListOpen = signal(false);
