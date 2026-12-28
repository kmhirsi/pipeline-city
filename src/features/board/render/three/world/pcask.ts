/* oxlint-disable import/max-dependencies -- the PCs that are not in view, with what builds and frees them */
// The PC beside the one in focus follows the game (pcs.ts). The page has no parts of it: the sim is asked for its snapshot once (`readMachine`), and the
// machine is built from that (`pcbuild.ts`).
import { machinesView } from '@/app/machinesView';
import * as simLink from '@/app/simLink';
import type { FromSim } from '@/worker/protocol';
import { machineKey } from '../machine3d';
import { atDetail } from './build';
import { linesFollow } from './lines';
import { dropComing, freePc, startPc } from './pcbuild';
import { atTiers } from './tiers';
import type * as pcsTypes from './pcs';
import { DESK_PC } from './places';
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
function freshen(c: Core, pc: StillPc, s: StillPc['s']): void {
  const { room } = c.held;
  if (machineKey(s) !== pc.key || !room) {
    c.held.coming = { id: pc.id, state: 'asked', pc: null, programs: [] };
    startPc(c, pc.id, s);
    return;
  }
  pc.s = s;
  atTiers(pc.at, () => {
    pc.m.syncCables(s, room.geo);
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
      } else if (data.type === 'machine' && c.held.other?.id === data.machine) {
        freshen(c, c.held.other, data.snapshot);
      } else if (data.type === 'machine' && c.held.focus === data.machine && serverInView()) {
        c.held.aside = data.snapshot;
        asideRev.value++;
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

/** The PC that stands beside did something: the sim tells what it is like now. */
function askAgain(c: Core): void {
  const { other } = c.held,
    now = performance.now();
  if (other?.stale === true && now - (other.askedAt ?? -Infinity) > AGAIN_MS) {
    other.stale = false;
    other.askedAt = now;
    ask(c, other.id);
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

/** The PC beside the one in focus follows the game: one that is not there yet is asked for, one that is gone goes; the lines of the second one with it. */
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
  if (id === null || (held.other && held.coming?.id !== held.other.id)) {
    dropComing(c);
  } else if (held.warmed && simLink.link.worker && held.coming?.id !== id) {
    dropComing(c);
    held.coming = { id, state: 'asked', pc: null, programs: [] };
    ask(c, id);
  }
  askAgain(c);
  askFocus(c);
  linesFollow(held);
}
