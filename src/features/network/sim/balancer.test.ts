// The rules of the load balancer (balancer.ts, runTimes.ts): who gets the next client, who is left out, and what it holds of its machine.

import { describe, expect, it } from 'vitest';
import { Balancer, BALANCER, balancerBytes, balancerShare, MINUTE, placesIn } from './balancer';
import { RunTimes } from './runTimes';

const K = 1024;
/** Machines 2, 3 and so on, with the ticks until each one ends the job. */
const members = (...ends: number[]): { id: number; ends: number }[] => ends.map((n, i) => ({ id: i + 2, ends: n }));

describe('the load balancer', () => {
  it('gives a client to the machine that ends his job first', () => {
    const b = new Balancer();
    expect(b.pick(members(20, 10, 10), 2)).toBe(3);
    expect(b.pick([], null)).toBeNull();
  });

  it('or to the machine whose turn it is, however busy', () => {
    const b = new Balancer();
    b.how = 'turn';
    expect(b.pick(members(90, 0, 0), 2)).toBe(2);
  });

  it('leaves a machine out after two bad answers in a row, and takes it back after two good ones', () => {
    const b = new Balancer();
    const said = [false, true, false, false, true, false, true, true].map((answers) => b.check(2, answers));
    expect(said).toStrictEqual([false, false, false, true, false, false, false, true]);
    b.check(3, false);
    b.check(3, false);
    expect(b.isOut(3)).toBe(true);
    expect(b.pick(members(50, 0, 10), 3)).toBe(4);
    b.how = 'turn';
    expect(b.pick(members(50, 0, 10), 3)).toBe(4);
  });

  it('costs processor time for each open job, and never all of it', () => {
    expect(balancerShare(0, 1000)).toBe(0);
    expect(balancerShare(8, 1000)).toBeCloseTo((8 * BALANCER.connCycles) / 1000);
    expect(balancerShare(1e6, 1000)).toBe(BALANCER.mostShare);
  });

  it('takes the small size on OS 2 and leaves a 128K stick the 96K of a Data job, the large one from OS 3', () => {
    expect(placesIn(1, 1e9)).toBe(0);
    expect(placesIn(2, 64 * K)).toBe(BALANCER.places.small);
    expect(128 * K - balancerBytes(BALANCER.places.small)).toBe(96 * K);
    expect(placesIn(2, 31 * K)).toBe(0);
    expect(placesIn(3, 64 * K)).toBe(BALANCER.places.small);
    expect(placesIn(3, 128 * K)).toBe(BALANCER.places.large);
  });

  it('forgets what it did after a minute', () => {
    const b = new Balancer();
    b.sent = [
      { tick: 1, machine: 2, sooner: 0 },
      { tick: 9, machine: 3, sooner: 4 },
    ];
    b.saved = [{ tick: 1, jobs: 2 }];
    b.tidy(MINUTE + 1);
    expect([b.sent.map((s) => s.machine), b.saved]).toStrictEqual([[3], []]);
  });
});

describe('the time that a job needs on a machine', () => {
  const JOB = { template: 'cli.sort', type: 'sort', cls: 'cli', scale: 1 },
    OTHER = { template: 'cli.log', type: 'log', cls: 'cli', scale: 1 };

  it('is learned from the jobs of the same kind, else from the other ones', () => {
    const times = new RunTimes(),
      guess = times.expected(1, JOB);
    expect(guess).toBeGreaterThan(0);
    times.learn(1, JOB, guess * 4);
    expect(times.expected(1, JOB)).toBeCloseTo(guess * 4);
    expect(times.expected(1, OTHER)).toBeGreaterThan(times.expected(2, OTHER));
  });

  it('follows a change, and starts again when the machine does', () => {
    const times = new RunTimes(),
      guess = times.expected(1, JOB);
    for (const ticks of [100, 100, 100, 100, 10, 10, 10, 10, 10, 10]) {
      times.learn(1, JOB, ticks);
    }
    expect(times.expected(1, JOB)).toBeLessThan(30);
    times.forget(1);
    expect(times.expected(1, JOB)).toBe(guess);
  });
});
