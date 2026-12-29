// A machine that takes no clients (drain.ts): what becomes of its jobs, who takes its share, and when it ends.

import { beforeAll, describe, expect, it } from 'vitest';
import { JobState } from '@/core/sim/memmap';
import { must } from '@/core/sim/must';
import { fleetRig } from '@/worker/game/fleet.testkit';
import { Game } from '@/worker/game/game';
import { takeOut } from '@/worker/game/site/leave';
import { handleMessage, newHost } from '@/worker/host';
import { ECONOMY } from '../../economy/sim/economy';
import { idleWork, suggestedSplit } from './split';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

/** (a scan is a long one here) */
const offers = (g: Game, template: string, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.enqueue({ template, scale: template === 'cli.scan' ? 4 : 1, net: true });
  }
};
const run = (g: Game, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    g.advanceBaseTick();
  }
};
const delivered = (fleet: readonly Game[]): number[] => fleet.map((g) => g.netCount.delivered);
const drainOf = (g: Game): number | undefined => g.machineSummary().drain?.left;
/** Runs until the machine has no job left. */
const untilEmpty = (g: Game): void => {
  for (let i = 0; i < 2000 && drainOf(g) !== 0; i++) {
    g.biz.first.advanceBaseTick();
  }
  expect(drainOf(g)).toBe(0);
};

function pair(): { a: Game; b: Game; fleet: Game[] } {
  const fleet = fleetRig(['pc']);
  return { a: must(fleet[0], 'PC 1'), b: must(fleet[1], 'PC 2'), fleet };
}

const waits = (g: Game): boolean => g.kernelJobs().some((j) => j.state === JobState.Queued);

/** Two PCs with ten jobs, and one of them waits in the queue of PC 2. */
function busyPair(): ReturnType<typeof pair> {
  const all = pair();
  offers(all.a, 'cli.scan', 10);
  for (let i = 0; i < 400 && !waits(all.b); i++) {
    all.a.advanceBaseTick();
  }
  expect(waits(all.b)).toBe(true);
  return all;
}

describe('a PC that takes no clients', () => {
  it('ends what it has begun, gives its waiting jobs back, and is empty then; no job is lost', () => {
    const { a, b, fleet } = busyPair(),
      had = b.reserved();
    expect(b.setDrain(true)).toStrictEqual({ ok: true });
    expect(b.reserved()).toBeLessThan(had);
    expect(drainOf(b)).toBeGreaterThan(0);
    untilEmpty(b);
    const done = b.netCount.delivered;
    b.powerButton();
    run(a, 3000);
    expect(b.netCount.delivered).toBe(done);
    expect(delivered(fleet).reduce((n, x) => n + x, 0)).toBe(10);
    expect([a.dropped, a.biz.expired, a.declined]).toStrictEqual([0, 0, 0]);
  });

  it('takes clients again at a press, and when it starts', () => {
    const { a, b } = pair();
    b.setDrain(true);
    offers(a, 'cli.log', 4);
    run(a, 20);
    expect(b.reserved()).toBe(0);
    expect(b.setDrain(false)).toStrictEqual({ ok: true });
    expect(b.setDrain(false)).toMatchObject({ ok: false });
    expect(drainOf(b)).toBeUndefined();
    b.setDrain(true);
    b.powerButton();
    expect(drainOf(b)).toBe(0);
    b.powerButton();
    expect(drainOf(b)).toBeUndefined();
  });

  it('keeps its place in a split by hand, and another PC has its clients meanwhile', () => {
    const { a, b, fleet } = pair();
    b.setPort('web');
    b.setDrain(true);
    expect(b.machineSummary().clients).toStrictEqual(['web']);
    expect(a.biz.serversFor('web')).toStrictEqual([a]);
    expect(a.biz.ownShares('web')).toBe(0);
    offers(a, 'web.page', 3);
    run(a, 1500);
    expect(delivered(fleet)).toStrictEqual([3, 0]);
    b.setDrain(false);
    expect(a.biz.serversFor('web')).toStrictEqual([b]);
  });

  it('is in no advice', () => {
    const { a, b } = pair();
    b.setDrain(true);
    expect(Object.values(suggestedSplit(a.biz)).flat()).not.toContain(b.id);
    offers(a, 'cli.log', 30);
    run(a, 60);
    expect(idleWork(a.biz)).toBeNull();
  });
});

describe('when nobody else can take the clients', () => {
  it('the only PC ends all that it has, and new clients wait at the router', () => {
    const { a, b } = pair();
    b.powerButton();
    offers(a, 'cli.log', 3);
    run(a, 25);
    const had = a.reserved();
    expect(had).toBeGreaterThan(0);
    a.setDrain(true);
    expect(a.reserved()).toBe(had);
    offers(a, 'cli.log', 2);
    const { length } = a.offersQ.waiting();
    untilEmpty(a);
    expect(a.offersQ.waiting()).toHaveLength(length);
    a.setDrain(false);
    run(a, 600);
    expect(a.offersQ.waiting()).toHaveLength(0);
  });

  it('all PCs can be empty at once, and nothing breaks', () => {
    const { a, b, fleet } = busyPair();
    a.setDrain(true);
    b.setDrain(true);
    untilEmpty(a);
    untilEmpty(b);
    const was = delivered(fleet);
    run(a, 50);
    expect(delivered(fleet)).toStrictEqual(was);
    b.setDrain(false);
    run(a, 3000);
    expect(delivered(fleet).reduce((n, x) => n + x, 0)).toBe(10);
  });

  it('needs an OS', () => {
    expect(new Game({ seed: 1, preassembled: true }).setDrain(true)).toMatchObject({
      ok: false,
      reason: /needs an OS/u,
    });
  });
});

describe('a machine that takes no clients, and what else happens to it', () => {
  it('loses power: its jobs are on its drive, and it takes clients again when it starts', () => {
    const { a, b, fleet } = busyPair();
    b.setDrain(true);
    b.powerButton();
    expect(drainOf(b)).toBeGreaterThan(0);
    b.powerButton();
    expect(drainOf(b)).toBeUndefined();
    run(a, 3000);
    expect(delivered(fleet).reduce((n, x) => n + x, 0)).toBe(10);
  });

  it('is saved, until it starts', () => {
    const { a, b } = pair();
    b.setDrain(true);
    const s = a.toSave();
    expect(s.fleet?.drained).toStrictEqual([b.id]);
    const back = Game.fromSave(s),
      two = must(back.biz.machine(b.id), 'PC 2');
    expect([back.draining, two.draining]).toStrictEqual([false, true]);
    two.powerButton();
    expect(two.draining).toBe(false);
    expect(back.toSave().fleet).not.toHaveProperty('drained');
    must(s.fleet, 'the business').drained = [9];
    expect(() => Game.fromSave(s)).toThrow(/fleet\.drained/u);
  });

  it('is sold like any other, and comes back with its undo', () => {
    const { a, b } = pair();
    b.setPort('web');
    b.setDrain(true);
    const back = takeOut(b);
    expect(a.biz.serversFor('web')).toStrictEqual([a]);
    back();
    expect(a.biz.machine(b.id)).toBe(b);
  });

  it('over the worker messages, for the machine that the message names', () => {
    const { a, b } = pair(),
      h = newHost();
    h.game = a;
    handleMessage(h, { type: 'setDrain', machine: b.id, on: true });
    expect([a.draining, b.draining]).toStrictEqual([false, true]);
  });
});
