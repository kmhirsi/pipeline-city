// What a job is worth, in time (docs/GAME.md "Pay"): the ticks each kind of job holds the PC that its level expects. The pay is this time at the
// level's rate, so the player's own PC never changes what a job pays: a faster one earns more because it finishes more of them.
// `jobTicks.test.ts` runs the jobs on those PCs and holds the table to them.

import { dexEntry, taskOfTemplate } from '../../jobs/sim/jobdex';
import { JOB_CLASSES, jobClass } from './levels';

/** Ticks by the almanac's id. The PC a level expects has the parts of the levels before it, and the card or the plan the job itself needs. */
export const JOB_TICKS: Readonly<Record<string, number>> = {
  // Levels 1 to 3 have no OS yet: the whole cycle by hand, from one key to the next.
  log: 22,
  calc: 25,
  checksum: 32,
  fib: 30,
  reverse: 30,
  gcd: 22,
  popcount: 23,
  sort: 31,
  matmul: 20,
  crc: 15,
  scan: 26,
  chase: 107,
  stream: 79,
  stencil: 38,
  transpose: 31,
  sieve: 43,
  db: 66,
  // The sums with a fraction, by the CPU alone: the maths coprocessor is a choice, so no level expects it.
  loan: 53,
  wave: 52,
  orbit: 125,
  hashtab: 32,
  page: 48,
  api: 38,
  dns: 38,
  form: 45,
  search: 39,
  upload: 32,
  image: 26,
  video: 34,
  secure: 27,
  verify: 15,
  measure: 20,
  encrypt: 33,
  vault: 24,
  rotate: 27,
  attest: 27,
  vadd: 63,
  saxpy: 65,
  thresh: 64,
  blur3: 142,
  poly: 65,
  mandel: 157,
  sphere: 75,
  npu: 52,
  perceptron: 25,
  deep: 61,
  // The threaded kinds, on `cpu5s` with OS 4 and nothing beside them.
  'hpc-reduce': 65,
  'hpc-matmul': 100,
  'hpc-nbody': 140,
  'hpc-montecarlo': 110,
  'hpc-sort': 250,
  'hpc-bfs': 260,
  'hpc-fft': 160,
};

interface JobShape {
  template: string;
  /** The kind as the monitor names it: a key of the mixed `cli` template says here which one it is. */
  type: string;
  cls: string;
  scale: number;
}

/** A client expects any job to take this long, whatever it is. */
const USUAL_TICKS = 30;

/** The time a long job (a picture, a batch) is given on top of a usual one: its client does not count it as waiting. */
export const longJobTicks = (job: JobShape): number => Math.max(0, Math.round(jobTicks(job)) - USUAL_TICKS);

/** The ticks a job is paid for. A key at another scale than its kind's (a sandbox key, a test) counts in proportion; a mixed template counts as its class's first kind. */
export function jobTicks({ template, type, cls, scale }: JobShape): number {
  const first = JOB_CLASSES.find((c) => c.id === cls)?.template;
  const entry = taskOfTemplate(template) ?? dexEntry(type) ?? (first === undefined ? undefined : taskOfTemplate(first));
  const ticks = JOB_TICKS[entry?.id ?? 'log'] ?? 0;
  const own = entry?.scale ?? jobClass(entry?.cls ?? cls)?.scale ?? 1;
  return (ticks * scale) / own;
}
