// Taking back a job that waits on the drive (`giveUpJob`), one case at a time. `giveUp.long.test.ts` declines at random on every kernel.

import { describe, expect, it } from 'vitest';
import { JobState } from '@/core/sim/memmap';
import { must } from '@/core/sim/must';
import { machine, until } from '@/worker/game/kernel.testkit';
import { KFAULTS } from '.';
import { hold, online, queued, stateOf } from './online.testkit';

describe('a job that waits on the drive', () => {
  it('on OS 1 it leaves at once while another one runs, and that one is not hurt', () => {
    const g = online(machine('os1', 'cpu2'));
    hold(g, true);
    const first = queued(g),
      second = queued(g);
    hold(g, false);
    until(g, () => stateOf(g, first) === JobState.Running);
    expect(g.declineKey(first)).toMatchObject({ ok: false, reason: 'running: the job is being run' });
    expect(g.declineKey(second).ok).toBe(true);
    expect(stateOf(g, second)).toBeUndefined();
    until(g, () => g.netCount.delivered === 1);
    expect(g.machine.bus.load32(KFAULTS)).toBe(0);
    expect(g.jobLog.map((e) => e.outcome).toSorted()).toStrictEqual(['declined', 'done']);
  });

  it('gives its key back with no cost, so that it can go to the offers again', () => {
    const g = online(machine('os3', 'cpu2'));
    hold(g, true);
    const id = queued(g),
      turnaround = g.avgTurnaround;
    const key = must(g.spool[0], 'the job');
    expect(g.giveUpJob(id)).toStrictEqual({ ok: true, key });
    expect(g.giveUpJob(id).ok).toBe(false);
    expect(g.reserved()).toBe(0);
    expect(g.avgTurnaround).toBe(turnaround);
    g.offersQ.giveBack(key);
    hold(g, false);
    until(g, () => g.netCount.delivered === 1);
  });

  it('is refused while the OS reads it back after a start', () => {
    const g = online(machine('os2', 'cpu2'));
    hold(g, true);
    const id = queued(g);
    g.powerButton();
    g.powerButton();
    until(g, () => g.restores.length > 0);
    expect(g.declineKey(id)).toMatchObject({
      ok: false,
      reason: 'reading back: the OS is reading the job from the drive after a start',
    });
    expect(g.keySnap(must(g.spool[0], 'the job'), g.kernelJobs()).declinable).toBe(false);
    until(g, () => g.netCount.delivered === 1);
  });

  it('an offer that a kernel has all the same leaves that kernel too when it is declined', () => {
    const g = online(machine('os3', 'cpu2'));
    hold(g, true);
    const id = queued(g);
    const key = must(g.spool.pop(), 'the job');
    g.offersQ.giveBack(key); // as `abandonDownload` does when the sender gives up before the kernel has read its ring
    expect(g.declineKey(id).ok).toBe(true);
    expect(stateOf(g, id)).toBeUndefined();
  });
});
