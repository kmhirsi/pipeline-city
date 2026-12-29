// What the game's OS window gives its pages (`OsPanel.tsx`): the store's actions, and the load history of the machine in view for the graphs.

import { dropDriveSet, makeDriveSet, setSpareBay } from '@/app/commands';
import { inView } from '@/app/machinesView';
import { formatDrive, setDataReserve, setSpoolAlloc } from '@/app/store';
import type { Snapshot } from '@/worker/protocol';
import { resourceRows } from './osui';
import { sampleHistory } from './ostabs';
import type * as ostabs from './ostabs';
import type * as osviews from './OsViews';

/** Kept while the window is closed, sampled only while it is open. */
const history: ostabs.OsHistory = new Map();
// (the graphs are of one machine)
inView.subscribe(() => {
  history.clear();
});

/** Takes a sample, and gives all of them. */
export function sampled(s: Snapshot): ostabs.OsHistory {
  sampleHistory(history, resourceRows(s));
  return history;
}

export const actions: osviews.OsActions = {
  formatDrive: (id) => {
    formatDrive(id);
  },
  setSpoolAlloc,
  setDataReserve,
  bays: {
    make: (order) => {
      makeDriveSet(order);
    },
    drop: (id, confirm) => {
      dropDriveSet(id, confirm);
    },
    spare: (bay, on) => {
      setSpareBay(bay, on);
    },
  },
};
