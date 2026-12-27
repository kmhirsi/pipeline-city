// The helper slot is a choice (HELPER.md "The proof"): on one machine and the same jobs, each module wins clearly at its own work and does nothing for the other's.
import { describe, expect, it } from 'vitest';
import * as rig from './helper.rig';
import { helperProfile } from './profile';
import { specsOfKind } from '@/features/board/sim/specs';

/** Base ticks the machine takes for three of each job, one after another, waiting for each result. */
function ticksFor(helper: rig.Helper, jobs: readonly (readonly [string, number])[]): number {
  const g = rig.machine(helper);
  rig.boot(g);
  const rounds = [0, 1, 2].flatMap(() => jobs);
  return rounds.reduce((sum, [template, scale]) => sum + rig.ticksOf(g, template, scale), 0);
}

const MEMORY = [
  ['mem.chase', 4],
  ['db.index', 1],
] as const;
const MATHS = [
  ['cli.loan', 1],
  ['cli.wave', 1],
  ['cli.orbit', 1],
] as const;

describe('the helper slot', () => {
  it('each module does its own work at least 15 % sooner, and the other work as before', () => {
    const none = { memory: ticksFor(null, MEMORY), maths: ticksFor(null, MATHS) };
    const cache = { memory: ticksFor('cache1', MEMORY), maths: ticksFor('cache1', MATHS) };
    const fpu = { memory: ticksFor('fpu1', MEMORY), maths: ticksFor('fpu1', MATHS) };
    expect(none.memory / cache.memory).toBeGreaterThan(1.15);
    expect(none.maths / fpu.maths).toBeGreaterThan(1.15);
    expect(none.memory / fpu.memory).toBeLessThan(1.03);
    expect(none.maths / cache.maths).toBeLessThan(1.06);
  });

  it('the shop shows the same choice', () => {
    const [cache, fpu] = specsOfKind('helper').map((s) => helperProfile(s));
    expect(cache?.memory).toBeGreaterThanOrEqual(1.3);
    expect(cache?.maths).toBeLessThanOrEqual(1.1);
    expect(fpu?.maths).toBeGreaterThanOrEqual(3);
    expect(fpu?.memory).toBe(1);
  });
});
