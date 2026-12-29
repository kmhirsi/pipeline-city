// What the button of a contract does.
import { focusMachine } from '@/app/machinesView';
import * as simLink from '@/app/simLink';
import { cancelMove, stopOrder } from '@/app/store';
import { closeLog } from '@/core/ui/panels/logState';
import { choosing } from './contractsState';
import type { RowAct } from './rowTypes';

export function runAct(act: RowAct): void {
  if (act.does === 'send') {
    for (const m of act.send) {
      simLink.send(m);
    }
  } else if (act.does === 'visit') {
    focusMachine(act.machine);
    closeLog();
  } else if (act.does === 'move') {
    choosing.value = { move: act.id };
  } else if (act.does === 'cancel') {
    cancelMove(act.id);
  } else {
    stopOrder();
  }
}
