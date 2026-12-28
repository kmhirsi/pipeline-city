import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { econ } from '@/worker/game/testkit';
import { dexEntry } from '../../jobs/sim/jobdex';
import * as repCause from './repCause';

const { feedParts, mainCause } = repCause;

/** The average and its parts after each event, from an average of `from`, with a step of 0.3. */
function fed(from: number, events: [repCause.RepCause, number][]): { avg: number; parts: repCause.RepParts } {
  let avg = from;
  let parts: repCause.RepParts = {};
  for (const [cause, ticks] of events) {
    avg += 0.3 * (ticks - avg);
    parts = feedParts(parts, cause, { ticks, weight: 0.3 });
  }
  return { avg, parts };
}

const run = (g: Game, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    g.advanceBaseTick();
  }
};

/** A level 5 game (the target is 120 ticks) with one job in the tray, no arrivals, and clients that are no friends. */
const oneJob = (): Game =>
  new Game({ seed: 4, preassembled: true, startLevel: 5, economy: { ...econ(), friendlyLevel: 0 } });

/** The same with an empty tray, so that no waiting job counts. */
function noJobs(): Game {
  const g = oneJob();
  for (const k of g.tray.waiting()) {
    g.tray.take(k.id);
  }
  return g;
}

describe('the parts of the turnaround average', () => {
  it('add up to the average, with the start as the rest', () => {
    const { avg, parts } = fed(60, [
      ['slow', 200],
      ['expired', 180],
      ['slow', 20],
    ]);
    const all = Object.values(parts);
    const share = all.reduce((s, p) => s + p.share, 0);
    const ticks = all.reduce((s, p) => s + p.ticks, 0);
    expect(share).toBeCloseTo(1 - 0.7 ** 3, 9);
    expect(ticks + (1 - share) * 60).toBeCloseTo(avg, 9);
  });

  it('name the cause that lifts the average the most over the target', () => {
    const slow = fed(60, [
      ['expired', 180],
      ['slow', 400],
    ]);
    expect(mainCause(slow.parts, slow.avg, 60)).toBe('slow');
    const gone = fed(60, [
      ['slow', 30], // quick work is not the reason, however often it comes
      ['expired', 180],
      ['slow', 30],
      ['slow', 30],
    ]);
    expect(mainCause(gone.parts, gone.avg, 60)).toBe('expired');
  });

  it('name nothing when the start (or a value set by hand) is what is high', () => {
    const { avg, parts } = fed(400, [['slow', 70]]);
    expect(mainCause(parts, avg, 60)).toBeNull();
    expect(mainCause({}, 60, 60)).toBeNull();
  });
});

/** A saved game whose clients are no friends. */
const load = (save: Parameters<typeof Game.fromSave>[0]): Game => Game.fromSave(save, { friendlyLevel: 0 });

describe('the reason of a low reputation', () => {
  it('there is none at the start, and a job left waiting past the target is the first', () => {
    const g = oneJob();
    expect(g.snapshot()).toMatchObject({ reputation: 1, reputationReason: null });
    run(g, 119);
    expect(g.snapshot().reputationReason).toBeNull();
    run(g, 6);
    expect(g.snapshot().reputation).toBeLessThan(1);
    expect(g.snapshot().reputationReason).toBe('waiting');
  });

  it('a slow delivery says slow, and quick ones clear it', () => {
    const g = noJobs();
    g.countTurnaround('slow', { ticks: 500 });
    expect(g.snapshot().reputationReason).toBe('slow');
    for (let i = 0; i < 12; i++) {
      g.countTurnaround('slow', { ticks: 40 });
    }
    expect(g.snapshot().reputation).toBeGreaterThan(1);
    expect(g.snapshot().reputationReason).toBeNull();
  });

  it('a full tray says so', () => {
    const economy = { baseDemandPerTick: 1, queueCap: 2, friendlyLevel: 0 };
    const g = new Game({ seed: 3, preassembled: true, startLevel: 5, economy });
    run(g, 10);
    expect(g.dropped).toBeGreaterThan(0);
    expect(g.snapshot().reputationReason).toBe('full');
  });

  it('a job the machine cannot run says so when its client takes it back', () => {
    const g = noJobs();
    g.enqueue({ template: 'secure.sign', cls: 'secure' });
    run(g, g.deadlineTicks() + 1);
    expect(g.expired).toBe(1);
    expect(g.snapshot().reputationReason).toBe('expired');
  });

  it('survives a save, and an older save without it gives no reason', () => {
    const g = noJobs();
    g.countTurnaround('contract', { ticks: 900 });
    const { repParts, ...older } = g.toSave();
    expect(load({ ...older, repParts }).snapshot().reputationReason).toBe('contract');
    const old = load(older).snapshot();
    expect(old.reputation).toBeLessThan(1);
    expect(old.reputationReason).toBeNull();
    const bad = { ...older, repParts: { slow: { share: 'x', ticks: 1 } } };
    expect(() => Game.fromSave(bad)).toThrow(/repParts/u);
  });
});

/** When a graph search (260 ticks of work) that nobody starts takes the reputation under 1. */
function lowAfter(startLevel: number): number {
  const g = new Game({ seed: 4, preassembled: true, startLevel, economy: econ() });
  for (const k of g.tray.waiting()) {
    g.tray.take(k.id);
  }
  // (every machine can run it here: this is about the clients' patience)
  g.runnable = () => true;
  g.enqueue({ template: 'hpc.bfs', scale: dexEntry('hpc-bfs')?.scale, cls: 'hpc' });
  const from = g.baseTick;
  while (g.reputation() >= 1 && g.baseTick - from < 1000) {
    g.advanceBaseTick();
  }
  return g.baseTick - from;
}

describe('a long job', () => {
  it('is not late while it runs in its own time, from level 14 on', () => {
    const own = 230;
    expect(lowAfter(13)).toBeLessThan(60);
    expect(lowAfter(14)).toBeGreaterThan(own);
    expect(lowAfter(14)).toBeLessThan(own + 60);
  });
});

/** A PC that nobody touches for ten minutes, from `startLevel`. */
const leftAlone = (startLevel: number): Game => {
  const g = new Game({ seed: 4, preassembled: true, startLevel });
  run(g, 600);
  return g;
};

describe('the first clients are friends', () => {
  it.each([1, 2, 3, 4, 5])('at level %i a long wait does not take the reputation under 1', (level) => {
    const s = leftAlone(level).snapshot();
    expect(s.dropped).toBeGreaterThan(0);
    expect(s.reputation).toBe(1);
    expect(s.reputationReason).toBeNull();
  });

  it('then it does, more with each level: a PC left alone has 0.94 at level 6 and the floor from level 10', () => {
    const left = [6, 7, 8, 9, 10, 11].map((level) => leftAlone(level).snapshot());
    const floor = 0.4;
    const want = [0.1, 0.25, 0.45, 0.7, 1, 1].map((mind) => 1 - mind * (1 - floor));
    expect(left.map((s) => s.reputation.toFixed(2))).toStrictEqual(want.map((rep) => rep.toFixed(2)));
    expect(left.map((s) => s.reputationReason)).not.toContain(null);
  });

  it.each([1, 5])('at level %i a player who reads for ten minutes keeps a reputation over 1', (startLevel) => {
    const g = new Game({ seed: 4, preassembled: true, startLevel });
    g.countTurnaround('slow', { ticks: 10 });
    const earned = g.reputation();
    run(g, 600);
    expect(earned).toBeGreaterThan(1);
    expect(g.dropped).toBeGreaterThan(0);
    expect(g.reputation()).toBe(earned);
  });

  it('fast work still lifts it over 1', () => {
    const g = new Game({ seed: 4, preassembled: true });
    g.countTurnaround('slow', { ticks: 10 });
    expect(g.reputation()).toBeGreaterThan(1);
  });
});
