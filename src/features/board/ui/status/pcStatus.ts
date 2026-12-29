// What the tag over a PC shows, for one machine. The tag takes this and an anchor only, so a second machine needs no new tag.
import { fitting } from '@/app/interaction';
import { machinesView } from '@/app/machinesView';
import { plainStatus } from '@/core/ui/logic';
import { drainWord } from '@/core/ui/logicMachine';
import { programRate, rateText } from '@/features/jobs/ui/programRate';
import type { Snapshot } from '@/worker/game/game';
import type { Alert } from '../../sim/alerts/types';

export interface PcStatus {
  id: number;
  name: string;
  /** The state in plain words, and the sentence behind it (its tooltip). */
  word: string;
  title: string;
  tone: 'busy' | 'ok' | 'warn' | 'bad' | 'idle';
  /** How far the state has come (0 to 1); null: it works, and nobody knows for how long. */
  ring: number | null;
  /** The machine can start with a press: the tag shows the Boot button. */
  boot: boolean;
  powered: boolean;
  /** Programs that finished in the last minute of game time. */
  rate: string;
  warnings: readonly Alert[];
}

/** A new board or case is made ready and moves in: nobody knows for how long, and the PC does not start meanwhile. */
const FITTING = {
  word: 'Fitting…',
  title: 'The new board or case is made ready, then it goes in with the parts.',
  tone: 'busy',
  ring: null,
} as const;

/** Where the player splits the clients by hand a new machine gets none until he sends it some, and one that lacks the parts never does: it would wait for ever. */
const NO_CLIENTS = {
  word: 'No clients yet',
  title: 'This machine gets no clients. Press the router beside this to see why, and to give it some.',
  tone: 'warn',
  ring: 1,
} as const;

const getsNone = ({ phase, net, plugged }: Snapshot, id: number): boolean =>
  phase === 'idle-os' &&
  plugged === null &&
  net.transfers.length === 0 &&
  machinesView.value.machines.length > 1 &&
  machinesView.value.machines.some((m) => m.id === id && m.clients.length === 0);

function stateOf(s: Snapshot, id: number): Pick<PcStatus, 'word' | 'title' | 'tone' | 'ring'> {
  if (fitting.value) {
    return FITTING;
  }
  const m = machinesView.value.machines.find((x) => x.id === id),
    drain = m ? drainWord(m) : null;
  if (drain) {
    return {
      ...drain,
      title: 'This machine takes no new clients. The Machine drawer has the button that lets them in again.',
    };
  }
  return getsNone(s, id) ? NO_CLIENTS : plainStatus(s);
}

/** `s` is of the machine with this id. `warnings`: what is wrong with it (`sim/alerts/alerts.ts`). */
export function pcStatus(
  s: Snapshot,
  { id, name }: { id: number; name: string },
  warnings: readonly Alert[],
): PcStatus {
  const { word, title, tone, ring } = stateOf(s, id);
  return {
    id,
    name,
    word,
    title,
    tone,
    ring,
    boot: tone === 'idle',
    powered: s.powered,
    rate: rateText(programRate(s, id)),
    warnings,
  };
}
