// How long each kind of job takes on each machine, learned from the jobs that ended. The load balancer reads it (`balancer.ts`): a PC with no AI card can need seven times
// as long for an AI job as the one beside it. A machine that starts is learned again, because its parts can be new. Not saved.

import { jobTicks } from '../../economy/sim/jobTicks';

type Job = Parameters<typeof jobTicks>[0];

/** The last so many jobs of a kind count most. */
const LAST = 4;
/** A machine that has shown nothing yet: about half of the time in the table, as a good PC needs. */
const FIRST_GUESS = 0.5;

interface Mean {
  /** The time that a job took, as a part of its time in the table of the pay. */
  part: number;
  jobs: number;
}

const add = (m: Mean | undefined, part: number, last: number): Mean => {
  const jobs = Math.min(last, (m?.jobs ?? 0) + 1),
    was = m?.part ?? part;
  return { jobs, part: was + (part - was) / jobs };
};

export class RunTimes {
  private readonly known = new Map<number, { all?: Mean; kinds: Map<string, Mean> }>();

  /** A job of this kind ran for so many ticks on the machine. */
  learn(machine: number, job: Job, ticks: number): void {
    const usual = jobTicks(job),
      of = this.known.get(machine) ?? { kinds: new Map<string, Mean>() };
    if (usual <= 0) {
      return;
    }
    const part = ticks / usual;
    of.all = add(of.all, part, LAST * LAST);
    of.kinds.set(job.type, add(of.kinds.get(job.type), part, LAST));
    this.known.set(machine, of);
  }

  /** The ticks that the job should need there. A kind that the machine has not run yet goes by the others. */
  expected(machine: number, job: Job): number {
    const of = this.known.get(machine);
    return jobTicks(job) * (of?.kinds.get(job.type)?.part ?? of?.all?.part ?? FIRST_GUESS);
  }

  forget(machine: number): void {
    this.known.delete(machine);
  }
}
