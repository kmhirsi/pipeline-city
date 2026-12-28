/* oxlint-disable import/max-dependencies -- the PCs that are not in view, with what builds and frees them */
// The PCs beside the one in focus follow the game (pcs.ts). The page has no parts of them: the sim is asked for its snapshot of each once (`readMachine`), and the
// machine is built from that (`pcbuild.ts`).
import { machinesView } from '@/app/machinesView';
import * as simLink from '@/app/simLink';
import type { FromSim } from '@/worker/protocol';
import { isHusk } from '../far/husk';
import { machineKey } from '../machine3d';
import { atDetail } from './build';
import { crowded } from './husks';
import { linesFollow } from './lines';
import { dropComing, freePc, startPc } from './pcbuild';
import { stillOf } from './pcs';
import type * as pcsTypes from './pcs';
import { atTiers } from './tiers';
import { movePcs } from './pcmove';
import { asideRev, serverInView, shownPc } from './serverview';
import type { Core } from './world';

type StillPc = pcsTypes.StillPc;

/** The workers whose answers are heard. */
const heard = new WeakSet<Worker>();

/** The least time (ms) between two questions about the PC that stands. */
const AGAIN_MS = 1500;

/**
 * The PC beside as the sim has it now: a plug or a key that went in or out meanwhile. The layout is at its tiers for that. One whose parts changed (a
 * delivery fitted while the focus was here) is built again.
 */
function freshen(c: Core, pc: StillPc | null, s: StillPc['s']): void {
  const { room } = c.held;
  if (!pc) {
    return;
  }
  if (isHusk(pc.m)) {
    pc.s = s; // (its machine is built again when its parts are others: `husks.ts`)
    return;
  }
  if (machineKey(s) !== pc.key || !room) {
    c.held.coming = { id: pc.id, state: 'asked', pc: null, programs: [] };
    startPc(c, pc.id, s);
    return;
  }
  pc.s = s;
  const { m } = pc;
  atTiers(pc.at, () => {
    m.syncCables(s, room.geo);
  });
  c.held.cheaps.get(pc.m.root)?.sync();
  c.stage.demand.ask();
}

/** Asks the sim for the PC `id` as it stands. */
function ask(c: Core, id: number): void {
  const { worker } = simLink.link;
  if (worker && !heard.has(worker)) {
    heard.add(worker);
    worker.addEventListener('message', ({ data }: MessageEvent<FromSim>) => {
      if (data.type === 'machine' && c.held.coming?.id === data.machine) {
        startPc(c, data.machine, data.snapshot);
      } else if (data.type === 'machine' && stillOf(c.held, data.machine)) {
        freshen(c, stillOf(c.held, data.machine), data.snapshot);
      } else if (data.type === 'machine' && c.held.focus === data.machine && serverInView()) {
        c.held.aside = data.snapshot;
        asideRev.value++;
      }
    });
  }
  simLink.send({ type: 'readMachine', machine: id });
}

/** The PCs that stand beside the one in focus: all that the game has in the room (one that waits in Parts does not stand). */
const besideIds = ({ held }: Core): number[] =>
  machinesView
    .peek()
    .machines.filter((m) => m.kind === 'pc' && m.id !== held.focus && m.place !== null)
    .map((m) => m.id);

/** Do all of them stand, or can they not be built? */
export const besideStands = (c: Core): boolean =>
  c.held.coming?.state === 'failed' || besideIds(c).every((id) => stillOf(c.held, id) !== null);

/** Was it built at the detail that the page draws now? */
const sameDetail = ({ at }: StillPc): boolean => at.key === atDetail(at).key;

/** A PC that stands beside did something: the sim tells what it is like now. */
function askAgain(c: Core): void {
  const now = performance.now();
  for (const pc of c.held.others) {
    if (pc.stale === true && now - (pc.askedAt ?? -Infinity) > AGAIN_MS) {
      pc.stale = false;
      pc.askedAt = now;
      ask(c, pc.id);
    }
  }
}

/** While a server is in view, the sim tells now and then what the PC in focus does. */
function askFocus(c: Core): void {
  const now = performance.now();
  if (serverInView() && now - c.held.asideAt > AGAIN_MS) {
    c.held.asideAt = now;
    ask(c, c.held.focus);
  }
}

/** A game shows a server first: the PC in focus has not come yet, and what stands goes on until it does. */
export function pcAway(c: Core): boolean {
  if (!c.held.machine || !serverInView() || shownPc(c.held).s) {
    return false;
  }
  askFocus(c);
  return true;
}

/** One that is not there yet is asked for and built, one at a time. */
function askNext(c: Core, ids: readonly number[]): void {
  const { held } = c,
    { coming } = held;
  if (coming && !ids.includes(coming.id)) {
    dropComing(c);
  }
  if (!held.machine || !simLink.link.worker || (held.coming && held.coming.state !== 'failed')) {
    return;
  }
  // (one that could not be built waits until all the others stand)
  const id = ids.find((x) => !stillOf(held, x) && held.coming?.id !== x);
  if (id !== undefined && !crowded(c)) {
    dropComing(c);
    held.coming = { id, state: 'asked', pc: null, programs: [] };
    ask(c, id);
  }
}

/** One frame: the next PC of the game comes as soon as one that stands is freed (`crowded`), also while the game sends nothing (it is paused, or all its PCs are off). */
export function nextBeside(c: Core): void {
  if (c.held.inGame && c.held.others.length > 0 && !c.held.coming) {
    askNext(c, besideIds(c));
  }
}

/** The PCs beside the one in focus follow the game: one that is gone goes, one whose place changed goes there; the lines of the second one come with them. */
export function followBeside(c: Core): void {
  const { held } = c,
    ids = held.inGame ? besideIds(c) : [];
  // (a change of detail builds every part again)
  if (held.coming?.pc && !sameDetail(held.coming.pc)) {
    dropComing(c);
  }
  const gone = held.others.filter((pc) => !ids.includes(pc.id) || !sameDetail(pc));
  if (gone.length > 0) {
    held.others = held.others.filter((pc) => !gone.includes(pc));
    for (const pc of gone) {
      freePc(c, pc);
    }
  }
  askNext(c, ids);
  movePcs(c);
  askAgain(c);
  askFocus(c);
  linesFollow(held);
}
