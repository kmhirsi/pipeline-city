// Opens the OS window of a machine on its Apps tab.

import { osOpen } from '@/core/ui/panelState';
import { withMachine } from '@/features/jobs/ui/window/withMachine';
import { osTab } from '../ostabs';

export function openApps(machine: number | null): void {
  withMachine(machine, () => {
    osTab.value = 'apps';
    osOpen.value = true;
  });
}
