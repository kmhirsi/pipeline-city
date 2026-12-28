// What a delivered job counts for the last goal. The engine holds the numbers of the best server in `output.long.test.ts`.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Game } from '@/worker/game/game';
import { econ } from '@/worker/game/testkit';
import { JOB_CLASSES } from '../../economy/sim/levels';
import { BEST_WORK, FLAT_KW, flatTicks } from './output';

const job = (template: string, cls: string, scale = 1) => ({ template, type: template, cls, scale });

describe('what a job counts', () => {
  it('has a best machine for each class of job (a contract holds data: it is no job)', () => {
    const jobs = JOB_CLASSES.filter((c) => c.contract !== true).map((c) => c.id);
    expect(Object.keys(BEST_WORK).toSorted()).toStrictEqual(jobs.toSorted());
  });

  it('is the time that the best flat needs for it: a longer job counts more', () => {
    const once = flatTicks(job('cli.log', 'cli'));
    expect(once).toBeGreaterThan(0);
    expect(flatTicks(job('cli.log', 'cli', 2))).toBeCloseTo(2 * once, 9);
  });

  it('leaves the power of the air conditioner out of the flat', () => {
    expect(FLAT_KW).toBeGreaterThan(3.2);
    expect(FLAT_KW).toBeLessThan(3.68);
  });

  it('is the same at any price, and nothing for a job that crashed', () => {
    const g = new Game({ seed: 4, preassembled: true, economy: econ() }),
      { power } = g.biz.site,
      key = must(g.tray.waiting()[0], 'a job');
    g.deliver(key, 'done');
    expect(power.delivered).toBeCloseTo(flatTicks(key), 9);
    g.deliver({ ...key, payMul: 9 }, 'done');
    expect(power.delivered).toBeCloseTo(2 * flatTicks(key), 9);
    g.deliver({ ...key, result: 'SEGFAULT' }, 'done');
    expect(power.delivered).toBeCloseTo(2 * flatTicks(key), 9);
  });
});
