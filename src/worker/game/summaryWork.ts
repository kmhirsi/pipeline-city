// The jobs on a machine in the short account of it (`MachineSummary`): what the Jobs window counts for the whole business. Plain helpers for summary.ts,
// not `Game` methods.

import { CLIENT_TYPES } from '../../features/business/sim/clientTypes';
import { tooLongAt } from '../../features/economy/sim/waiting';
import type { Game } from './game';
import type { KeyStage } from './types';
import type { MachineSummary, MachineWarning, WorkSnap } from './typesFleet';

const AT: Record<Exclude<KeyStage, 'tray' | 'offer'>, WorkSnap['at']> = {
  downloading: 'line',
  ingesting: 'line',
  spooled: 'line',
  queued: 'line',
  running: 'run',
  result: 'out',
  flashing: 'out',
  uploading: 'out',
  done: 'out',
};

/** Where the job is. A key in the port of a PC with no OS has no stage of its own: it runs as soon as the PC is on, and lies there while it is off. */
function placeOf(g: Game, stage: KeyStage): WorkSnap['at'] {
  if (stage !== 'tray' && stage !== 'offer') {
    return AT[stage];
  }
  return !g.os && g.powered && !g.postError ? 'run' : 'line';
}

/** Its clients wait: the reputation of the whole business falls for it, so it says what helps. */
export function waitWarnings(g: Game): MachineWarning[] {
  const client = tooLongAt(g),
    help = g.biz.room.sharing === 'hand' ? 'share them' : 'make a machine faster';
  return client === null
    ? []
    : [{ kind: 'wait', text: `${CLIENT_TYPES[client].name} clients wait too long: ${help}, or raise the price` }];
}

/** The jobs that this machine has now, how many more fit in its queue, how many it runs at a time, and whether it takes no new ones. */
export function workOf(g: Game): Pick<MachineSummary, 'work' | 'freePlaces' | 'atOnce' | 'drain'> {
  const keys = [...(g.plugged ? [g.plugged] : []), ...g.downloads.map((t) => t.key), ...g.rx, ...g.spool],
    jobs = keys.length > 0 ? g.kernelJobs() : [];
  const work = [...new Set(keys)].map((k): WorkSnap => {
    const { id, type, ranAt } = k,
      at = placeOf(g, g.stageOf(k, jobs));
    return at === 'run' && ranAt !== undefined ? { id, type, at, ran: g.ranOf(k) } : { id, type, at };
  });
  return {
    work,
    freePlaces: Math.max(0, (g.os?.queueSlots ?? 0) - g.reserved()),
    atOnce: g.os ? g.osProgramSlots(g.os.spec) : 1,
    ...(g.draining && { drain: { left: work.length } }),
  };
}
