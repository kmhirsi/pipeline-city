import { describe, expect, it } from 'vitest';
import { QUICK_TASKS } from './benchtasks';
import type * as bench from './benchtasks';
import { CHALLENGES, quickScore } from './challenges';
import type * as challenges from './challenges';

/** A machine with this score in each quick task. */
const machine = (score: number, over: Partial<challenges.Scored> = {}): challenges.Scored => ({
  results: Object.fromEntries(QUICK_TASKS.map((id) => [id, { id, score, seconds: 1 }])),
  price: 100_000,
  loadW: 400,
  fans: 8,
  ...over,
});

/** The same machine with one task's result changed. */
const withTask = (m: challenges.Scored, change: Partial<bench.TaskResult>): challenges.Scored => {
  const id = QUICK_TASKS[0] ?? '';
  return { ...m, results: { ...m.results, [id]: { id, score: 1000, seconds: 1, ...m.results[id], ...change } } };
};

const met = (m: challenges.Scored): string[] => CHALLENGES.filter((c) => c.met(m)).map((c) => c.id);

describe('the build challenges', () => {
  it('count only a machine with a score in each quick task', () => {
    const m = machine(9000, { price: 1, loadW: 1, fans: 0 });
    expect(met(m)).toStrictEqual(['cheap', 'quiet', 'lean']);
    expect(quickScore(withTask(m, { score: null }))).toBeNull();
    expect(met(withTask(m, { score: null }))).toStrictEqual([]);
    expect(met({ ...m, results: {} })).toStrictEqual([]);
  });

  it('ask for the work and the saving together, up to the limit itself', () => {
    expect(met(machine(2000, { price: 40_000 }))).toStrictEqual(['cheap']);
    expect(met(machine(2000, { price: 40_001 }))).toStrictEqual([]);
    expect(met(machine(1990, { price: 40_000 }))).toStrictEqual([]);
    expect(met(machine(3000, { fans: 2 }))).toStrictEqual(['quiet']);
    expect(met(machine(3000, { fans: 3 }))).toStrictEqual([]);
    expect(met(machine(3000, { loadW: 100 }))).toStrictEqual(['lean']);
    expect(met(machine(3000, { loadW: 101 }))).toStrictEqual([]);
  });

  it('do not call a machine quiet that ran hot, and say so', () => {
    const hot = withTask(machine(5000, { fans: 1 }), { slowed: 'the CPU ran hot' });
    expect(met(hot)).toStrictEqual([]);
    expect(CHALLENGES.find((c) => c.id === 'quiet')?.read(hot)).toBe('1 fan, but it was slowed');
  });
});
