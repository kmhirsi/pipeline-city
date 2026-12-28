// How much of the flat the player uses: what the machines deliver, against a flat full of the best machines (SITE.md "The last goal"). Pure.
//
// A delivered job counts with its time in the pay table (`JOB_TICKS`), which is its pay at a normal price: the price level, the wait, a bonus, the reputation and the
// player's level change nothing. A job that crashes, or that no machine can do, counts nothing. Each class of job is measured against the best machine for that class,
// so every way to play has the same way to go.

import { jobTicks } from '../../economy/sim/jobTicks';
import { AMBIENT_C } from '../../board/sim/specs';
import { CIRCUITS, continuousW } from './circuits';
import { costOf } from './climate';

/**
 * What the best server gets done: ticks of paid work in one tick, for each kW from the wall. Measured with two `cpus3`, `heats3`, `psus3`, OS 4, the best card for the
 * class and a queue that never ends (3 seeds, 10 minutes of play; the seeds differ by 5 %). `output.long.test.ts` holds it to the engine.
 */
export const BEST_WORK = {
  cli: 47,
  maths: 78,
  scan: 56,
  db: 54,
  web: 51,
  secure: 36,
  gpu: 45,
  npu: 28,
  hpc: 40,
} as const;

/**
 * The part of that pace which a whole flat keeps: the first PC and the desk take power too, and the servers share the lines and the clients. Measured with 11 such
 * servers and clients without end: 0.67 with the level's mix, 0.63 with web clients the most, 0.59 with Compute.
 */
const TOGETHER = 0.66;

/** What the wires give all day, less what the best air conditioner takes to carry that heat out (kW). */
export const FLAT_KW = ((): number => {
  const wall = CIRCUITS.reduce((sum, c) => sum + continuousW(c), 0);
  return (wall - costOf('aircon2', AMBIENT_C, wall).drawW) / 1000;
})();

type Job = Parameters<typeof jobTicks>[0];

const isBest = (cls: string): cls is keyof typeof BEST_WORK => Object.hasOwn(BEST_WORK, cls);

/** The ticks that a flat full of the best machines needs for this job. The sum of them over a time, divided by that time, is the part of the flat that is in use. */
export const flatTicks = (job: Job): number =>
  jobTicks(job) / (BEST_WORK[isBest(job.cls) ? job.cls : 'cli'] * FLAT_KW * TOGETHER);
