// A job the player declines while it waits in the kernel's queue is gone: the kernel may be starting it at that moment (`claimJob`), and copies of its segments may still be on the wire.

import { describe, expect, it } from 'vitest';
import { Prng } from '@/core/sim';
import { JobState, NICA, NICK } from '@/core/sim/memmap';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { machine, until } from '@/worker/game/kernel.testkit';
import { hold, offer, online, queued, server } from './online.testkit';
import { handleMessage, newHost } from '@/worker/host';
import { KFAULTS } from '.';

const RIGS: readonly { name: string; make: () => Game }[] = [
  { name: 'os1', make: () => machine('os1', 'cpu2') },
  { name: 'os2', make: () => machine('os2', 'cpu2') },
  { name: 'os2 on two cores', make: () => machine('os2', 'cpu2d') },
  { name: 'os3', make: () => machine('os3', 'cpu2') },
  { name: 'os3 on two cores', make: () => machine('os3', 'cpu2d') },
  { name: 'os4', make: () => machine('os4', 'cpu2d') },
  { name: 'os3 on a server', make: () => server('os3') },
  { name: 'os4 on a server', make: () => server('os4') },
];
const JOBS = ['cli.scan', 'cli.calc', 'cli.log'] as const;

/** Jobs come in and the player declines waiting ones at random ticks, the next to run as often as any other. Gives what was offered and what was declined. */
function declineAtRandom(g: Game, rng: Prng, ticks: number): { offered: number; gone: Set<number>; seen: string[] } {
  const host = { ...newHost(), game: g, business: g.biz };
  const gone = new Set<number>();
  const seen: string[] = [];
  let offered = 0;
  const look = (): void => {
    for (const j of g.kernelJobs().filter((x) => gone.has(x.key))) {
      seen.push(`job ${j.key} in state ${j.state}`);
    }
  };
  const decline = (): void => {
    const waiting = g
      .kernelJobs()
      .filter((j) => j.state === JobState.Queued)
      .toSorted((a, b) => a.seq - b.seq);
    const job = waiting[rng.nextInt(2) * rng.nextInt(Math.max(1, waiting.length))];
    if (job && !handleMessage(host, { type: 'declineJob', id: job.key }).some((m) => m.type === 'error')) {
      gone.add(job.key);
      look();
    }
  };
  for (let t = 0; t < ticks; t++) {
    for (; g.offersQ.waiting().length < 4; offered++) {
      g.enqueue({ template: must(JOBS[rng.nextInt(JOBS.length)], 'a template'), scale: 2, net: true });
    }
    g.advanceBaseTick();
    look();
    if (rng.nextInt(2) === 0) {
      decline();
    }
  }
  until(g, () => {
    look();
    return g.offersQ.waiting().length + g.downloads.length + g.rx.length + g.spool.length === 0;
  });
  until(g, () => g.kernelJobs().length === 0, 50);
  return { offered, gone, seen };
}

describe('a job declined while it waits in the queue', () => {
  it.each(RIGS)('$name: it never shows or runs again, and every other job is delivered', ({ make }) => {
    const g = online(make(), 0.2); // copies of the lost segments come late
    for (const seed of [1, 2, 3]) {
      const { declined, netCount } = g,
        before = netCount.delivered;
      const { offered, gone, seen } = declineAtRandom(g, new Prng(seed), 300);
      expect(seen).toStrictEqual([]);
      expect(gone.size).toBeGreaterThan(5);
      expect(g.declined - declined).toBe(gone.size);
      expect(g.netCount.delivered - before).toBe(offered - gone.size);
      expect(g.machine.bus.load32(KFAULTS)).toBe(0); // on OS 1 a store to the table used to kill the job that ran
      expect(g.machine.bus.load32(NICA + NICK.JOBS)).toBe(0);
    }
  });

  it("does not fill a server's ring: jobs that come after many declined ones still run", () => {
    const g = online(server('os3'));
    hold(g, true);
    queued(g);
    for (let k = 0; k < 70; k++) {
      expect(g.declineKey(queued(g)).ok).toBe(true);
    }
    queued(g);
    queued(g);
    hold(g, false);
    offer(g); // wakes the kernel
    until(g, () => g.netCount.delivered === 4);
    until(g, () => g.kernelJobs().length === 0);
  });
});
