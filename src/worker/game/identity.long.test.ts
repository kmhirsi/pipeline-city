// One PC plays the same game, tick for tick, whatever the state behind it looks like: the digests were written from the code before `Business`.
// A digest that moves means that a save, a snapshot or the order of the random draws moved. After a change that means to do that (a new pay table),
// check the money and the jobs of each line, then write them again with `npx vitest run src/worker/game/identity -u`.
import { describe, expect, it } from 'vitest';
import { keysRun, netRun, sandboxRun } from './identity.testkit';

describe('one machine, thousands of ticks', () => {
  it.each([1, 7, 4242])('a campaign on USB keys, seed %i', (seed) => {
    expect(keysRun(seed, 4000)).toMatchSnapshot();
  });
  it.each([
    { seed: 1, level: 4, cpu: 'cpu1' },
    { seed: 7, level: 6, cpu: 'cpu1' },
    { seed: 4242, level: 9, cpu: 'cpu2' },
  ])('a campaign with an OS and the network, seed $seed, level $level', ({ seed, level, cpu }) => {
    expect(netRun(seed, { ticks: 4000, level, cpu })).toMatchSnapshot();
  });
  it.each([3, 99])('a sandbox, seed %i', (seed) => {
    expect(sandboxRun(seed, 600)).toMatchSnapshot();
  });
});
