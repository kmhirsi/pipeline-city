// What the shop can say of a part for the player's own jobs: how quickly it does one, and how much it does with every core or lane at work. Pure.
import * as boardSim from '@/features/board/sim/specs';
import { minutesOf } from '@/features/board/sim/usedParts';
import * as cpu from '@/features/cpu/sim/cpuprofile';
import type { Snapshot } from '@/worker/game/game';
import { levelDef } from '../../../sim/levels';
import { JOB_CLASSES } from '../../../sim/levelsClasses';
import type * as classTypes from '../../../sim/levelsClasses';

type Lean = keyof cpu.CpuProfile;

/** Which of a processor's three speeds a class of job leans on. */
const LEANS: Partial<Record<classTypes.JobClassId, Lean>> = {
  scan: 'memory',
  db: 'memory',
  web: 'branchy',
  secure: 'branchy',
};

interface Share {
  id: classTypes.JobClassId;
  pct: number;
}

/** What the player's machine works on: the jobs of the level, and the operating system that shares them out. */
export interface Work {
  level: number;
  osTier: number;
}

/** The newest system, for a machine that the player does not look at now. */
const NEWEST = 4;

/** `here`: the parts are for the machine in view, so its own system counts. */
export const workOf = (s: Pick<Snapshot, 'level' | 'os'>, here: boolean): Work => ({
  level: s.level.level,
  osTier: here ? (s.os?.tier ?? 0) : NEWEST,
});

/** How many cores get a job: with OS 1, or none, one; with OS 2 two; with a later one all of them (`programSlotsOn`). */
export const coresUsed = (cores: number, osTier: number): number =>
  osTier >= 3 ? cores : Math.min(cores, Math.max(1, osTier));

/** The player's jobs by class, the largest first. */
export function jobShares(level: number): Share[] {
  const { mix } = levelDef(level);
  return JOB_CLASSES.map(({ id }) => ({ id, pct: mix[id] ?? 0 }))
    .filter((x) => x.pct > 0)
    .toSorted((a, b) => b.pct - a.pct);
}

/** How quickly a processor does one job of a class. */
export const speedOn = (specId: string, id: classTypes.JobClassId): number =>
  cpu.cpuProfile(specId)?.[LEANS[id] ?? 'compute'] ?? 0;

export interface Score {
  one: number;
  all: number;
}

/** A part's two scores for the player's mix of jobs: one job, and all that it does at once. */
export function scoreFor(work: Work, specId: string): Score {
  const spec = boardSim.getSpec(specId);
  if (spec?.kind === 'gpu') {
    const clock = spec.clock?.base ?? 0;
    return { one: clock, all: clock * (spec.gpu?.lanes ?? 0) };
  }
  if (spec?.kind !== 'cpu') {
    return { one: 0, all: 0 };
  }
  const one = jobShares(work.level).reduce((sum, { id, pct }) => sum + (speedOn(specId, id) * pct) / 100, 0);
  return { one, all: one * coresUsed(spec.cores ?? 1, work.osTier) };
}

/** Does the part run jobs, so that the list can say which one is the quickest? */
export const doesJobs = (specId: string): boolean => ['cpu', 'gpu'].includes(boardSim.getSpec(specId)?.kind ?? '');

export const wattsOf = (specId: string): number => boardSim.getSpec(specId)?.loadW ?? 1;

function boardFact(b: (typeof boardSim.ALL_PC_BOARDS)[number]): string {
  const dimm = b.slots.dimm ?? 0,
    lead = b.sharesCards === true ? '2 cards share jobs' : `${dimm} memory ${dimm === 1 ? 'slot' : 'slots'}`;
  return `${lead} · ${b.vrm.phases * b.vrm.ampsPerPhase} A`;
}

/** The few words over a tile in place of its tier: what sets it apart from the one beside it. Undefined: the tier says it. */
export function factOf(specId: string): string | undefined {
  const board = boardSim.ALL_PC_BOARDS.find((b) => specId === `board${b.tier}`);
  if (board !== undefined) {
    return boardFact(board);
  }
  const spec = boardSim.getSpec(specId);
  if (spec?.used !== undefined) {
    return `Works about ${minutesOf(spec.used.ticks)} min`;
  }
  if (spec?.kind === 'cpu') {
    const n = spec.cores ?? 1;
    return `${n} ${n === 1 ? 'core' : 'cores'} · ${spec.loadW} W`;
  }
  if (spec?.kind === 'cooler') {
    return spec.loop === undefined ? `${spec.coolingPerC} W for each °C` : 'Pump, needs a radiator';
  }
  if (spec?.kind === 'storage' && spec.life !== undefined) {
    return `Lasts ${spec.life} times as long`;
  }
  return spec?.kind === 'gpu' ? `${spec.gpu?.lanes ?? 0} lanes · ${spec.loadW} W` : undefined;
}
