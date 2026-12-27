// Whether the port table shows (PortTable.tsx), and when there is one to show.
import { signal } from '@preact/signals';
import { several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import type { Snapshot } from '@/worker/protocol';

export const portsOpen = signal(false);
export const openPorts = (): void => {
  portsOpen.value = true;
};
export const closePorts = (): void => {
  portsOpen.value = false;
};

/** With one machine every client goes to it, and without a router there is no table. */
export const portTableReady = (s: Snapshot): boolean => several.value && s.net.router !== null;

/** The same for the screen as it is now. */
export const hasPortTable = (): boolean => snapshot.value !== null && portTableReady(snapshot.value);
