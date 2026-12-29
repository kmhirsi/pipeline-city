// The Apps tab for the machine in view. A window that wants the page takes this.

import type { JSX } from 'preact';
import { inView, machinesView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/protocol';
import { AppsPage } from './AppsPage';

export function AppsTab({ s }: { s: Snapshot }): JSX.Element | null {
  const { machines } = machinesView.value,
    m = machines.find((x) => x.id === inView.value);
  return m ? <AppsPage s={s} m={m} machines={machines} /> : null;
}
