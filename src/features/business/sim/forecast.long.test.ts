// How true the forecast of a campaign is: the same shop played with and without it, against what the laptop said when it started
// (../BUSINESS.md "The forecast"). Heavy: it plays hours of game time.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { TYPE_IDS } from './clientTypes';
import type { TypeSnap } from './snapTypes';
import * as kit from './testkit';
import type { ClientType } from './types';

const SEEDS = [1, 2, 3, 4, 5, 6];
/** Minutes in which the shop learns its numbers, in which a campaign comes to its full effect, and the ones that are counted. */
const LEARN = 40;
const BUILD = 15;
const COUNT = 60;
/** The budget: the middle one. */
const BUDGET = 1;

const typeOf = (g: Game, id: ClientType): TypeSnap =>
  must(
    g.businessSnap()?.market?.types.find((t) => t.id === id),
    id,
  );

/** What the laptop said that the campaigns bring together, and what came: the profit and the jobs of the first type, a minute. */
interface Played {
  told: number;
  jobsTold: number;
  profit: number;
  jobs: number;
}

/** A shop that learns, starts these campaigns and goes on. */
function play(g: Game, types: readonly ClientType[]): Played {
  const [first = 'everyday'] = types;
  let told = 0;
  kit.run(g, LEARN);
  for (const type of types) {
    told += typeOf(g, type).campaigns[BUDGET]?.gain ?? 0;
    g.promote({ type, budget: BUDGET });
  }
  const { jobs: jobsTold } = typeOf(g, first);
  kit.run(g, BUILD);
  const { money } = g;
  let jobs = 0;
  kit.run(g, COUNT, () => {
    jobs += g.trade.s.rows.at(-1)?.done[TYPE_IDS.indexOf(first)] ?? 0;
  });
  return { told, jobsTold, profit: (g.money - money) / COUNT, jobs: jobs / COUNT };
}

const mean = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0) / xs.length;

/** The means over the seeds: the profit that was told and that came, and the same for the jobs. */
function trial(level: number, types: readonly ClientType[]): Record<'told' | 'real' | 'jobsTold' | 'jobs', number> {
  const all = SEEDS.map((seed) => {
    const without = play(kit.shop(level, { seed }), []);
    const { profit, told, jobsTold, jobs } = play(kit.shop(level, { seed }), types);
    return { told, jobsTold, jobs, real: profit - without.profit };
  });
  const of = (key: 'told' | 'real' | 'jobsTold' | 'jobs'): number => mean(all.map((x) => x[key]));
  return { told: of('told'), real: of('real'), jobsTold: of('jobsTold'), jobs: of('jobs') };
}

describe('the forecast against the played game', () => {
  it.each([
    [5, ['data']],
    [6, ['everyday']],
    [8, ['data']],
    [8, ['web']],
    // (two at once: the second one is told with the first one running)
    [6, ['data', 'everyday']],
  ] as const)(
    'has the sign and the size of the profit that a campaign brings: level %i, %o',
    (level, types) => {
      const { told, real, jobsTold, jobs } = trial(level, types);
      expect(Math.sign(told)).toBe(Math.sign(real));
      expect(Math.abs(told - real)).toBeLessThan(3);
      expect(jobsTold / jobs).toBeGreaterThan(0.75);
      expect(jobsTold / jobs).toBeLessThan(1.33);
    },
    600_000,
  );
});
