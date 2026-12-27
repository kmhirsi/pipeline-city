// Programs per minute: how many programs finished in the last 60 seconds of GAME time. Pure.
//
// One base tick counts as one second of game time (the game's clock, `fmtTicks`, and the energy model, `Snapshot.energy`, count the same), so the
// window is 60 base ticks at any speed of the game. A program has finished when its client has the result (`outcome: 'done'`).
// The count comes from the job log, which has the exact tick each job ended: two programs that end between two snapshots both count, and the log is
// in the save, so the number is right after a load.
import type { Snapshot } from '@/worker/game/game';

/** The window, in base ticks. */
const WINDOW_TICKS = 60;
/** How many entries the sim keeps in the log (`JOB_LOG_CAP`; the test compares the two). */
export const LOG_CAP = 60;

export interface ProgramRate {
  count: number;
  /** The whole log is younger than the window: older programs of this minute are gone from it, so there are `count` or more. */
  orMore: boolean;
}

/** `machine`: whose programs count (the log is of the whole business; a line without a machine is of the first one). */
export function programRate(s: Pick<Snapshot, 'jobLog' | 'baseTick'>, machine = 1): ProgramRate {
  const log = s.jobLog ?? [],
    recent = log.filter((e) => e.end > s.baseTick - WINDOW_TICKS);
  return {
    count: recent.filter((e) => e.outcome === 'done' && (e.machine ?? 1) === machine).length,
    orMore: recent.length >= LOG_CAP,
  };
}

/** `12`, or `60+` when the log cannot hold the whole minute. */
export const rateText = (r: ProgramRate): string => `${r.count}${r.orMore ? '+' : ''}`;
