// The Contracts page of the Jobs window (docs/UI.md "The Jobs window"): its lists, or the choice of a drive in their place. The styles come with the line that leads
// here (ContractsLine.tsx).
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import * as simLink from '@/app/simLink';
import type { Snapshot } from '@/worker/protocol';
import { choiceOf } from './choice';
import { choosing } from './contractsState';
import { DriveChooser } from './DriveChooser';
import { Lists } from './Lists';

/** While the page shows, the sim is asked for the drives of every machine this often (ms): it sends them for a while only (`showDrives`). */
const ASK_MS = 1000;

const ask = (): void => {
  simLink.send({ type: 'showDrives' });
};

function askForDrives(): () => void {
  const timer = setInterval(ask, ASK_MS);
  ask();
  return () => {
    clearInterval(timer);
    choosing.value = null;
  };
}

export function ContractsTab({ s }: { s: Snapshot }): JSX.Element {
  const choice = s.contracts ? choiceOf(s.contracts, choosing.value) : null;
  useEffect(askForDrives, []);
  return <div class="cx">{choice ? <DriveChooser key={choice.key} c={choice} /> : <Lists s={s} />}</div>;
}
