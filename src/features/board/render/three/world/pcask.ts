// The PC beside the one in focus follows the game (pcs.ts). The page has no parts of it: the sim is asked for its snapshot once (`readMachine`), and the
// machine is built from that (`pcbuild.ts`).
import { machinesView } from '@/app/machinesView';
import * as simLink from '@/app/simLink';
import type { FromSim } from '@/worker/protocol';
import { atDetail } from './build';
import { dropComing, freePc, startPc } from './pcbuild';
import type { StillPc } from './pcs';
import { DESK_PC } from './places';
import type { Core } from './world';

/** The workers whose answers are heard. */
const heard = new WeakSet<Worker>();

/** Asks the sim for the PC `id` as it stands. */
function ask(c: Core, id: number): void {
  const { worker } = simLink.link;
  if (!worker) {
    return;
  }
  dropComing(c);
  c.held.coming = { id, state: 'asked', pc: null, programs: [] };
  if (!heard.has(worker)) {
    heard.add(worker);
    worker.addEventListener('message', ({ data }: MessageEvent<FromSim>) => {
      if (data.type === 'machine' && c.held.coming?.id === data.machine) {
        startPc(c, data.machine, data.snapshot);
      }
    });
  }
  simLink.send({ type: 'readMachine', machine: id });
}

/** The PC that stands beside the one in focus: the desk's, else the one that stands on the bench, else the first other one. Null: the game has one PC. */
function besideId({ held }: Core): number | null {
  const ids = machinesView
    .peek()
    .machines.filter((m) => m.kind === 'pc' && m.id !== held.focus)
    .map((m) => m.id);
  return [DESK_PC, held.other?.id].find((id) => id !== undefined && ids.includes(id)) ?? ids[0] ?? null;
}

/** Was it built at the detail that the page draws now? */
const sameDetail = ({ at }: StillPc): boolean => at.key === atDetail(at).key;

/** The PC beside the one in focus follows the game: one that is not there yet is asked for, one that is gone goes. */
export function followBeside(c: Core): void {
  const { held } = c,
    id = held.inGame ? besideId(c) : null;
  // (a change of detail builds every part again)
  if (held.coming?.pc && !sameDetail(held.coming.pc)) {
    dropComing(c);
  }
  if (held.other && (held.other.id !== id || !sameDetail(held.other))) {
    freePc(c, held.other);
    held.other = null;
  }
  if (held.other || id === null) {
    dropComing(c);
  } else if (held.warmed && held.coming?.id !== id) {
    ask(c, id);
  }
}
