// The helper slot is a choice (HELPER.md "The proof"): on one machine and the same jobs, each module wins clearly at its own work and does nothing for the other's.
import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { fanSlots } from '@/features/board/sim';
import { helperProfile } from './profile';
import { specsOfKind } from '@/features/board/sim/specs';

type Helper = 'cache1' | 'fpu1' | null;

/** A level 7 machine: a 2-wide CPU, two sticks of DDR3, a SATA SSD and the first OS. */
function machine(helper: Helper): Game {
  const g = new Game({
    seed: 11,
    sandbox: true,
    preassembled: true,
    economy: { baseDemandPerTick: 0, startQueue: [] },
  });
  const put = (id: string): void => {
    const b = g.purchase(id);
    if (!b.ok) {
      throw new Error(`${id}: ${b.reason}`);
    }
    if (b.invId !== undefined && b.invId !== '') {
      const r = g.install(b.invId);
      if (!r.ok) {
        throw new Error(`${id}: ${r.reason}`);
      }
    }
  };
  for (const d of g.board.devices.filter((x) => x.spec === 'ram0')) {
    g.uninstall(d.id);
  }
  for (const id of ['case2', 'board2', 'psu2', 'cpu2', 'cooler1', 'ram1b', 'ram1b', 'ssd1', 'os1']) {
    put(id);
  }
  if (helper !== null) {
    put(helper);
  }
  for (const s of fanSlots(g.board)) {
    if (s.size === 120 && !g.board.devices.some((d) => d.slot === s.id)) {
      put('fan120');
    }
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  const on = g.powerButton();
  if (!on.ok) {
    throw new Error(on.reason);
  }
  return g;
}

/** Base ticks the machine takes for three of each job, one after another, waiting for each result. */
function ticksFor(helper: Helper, jobs: readonly (readonly [string, number])[]): number {
  const g = machine(helper);
  for (let i = 0; i < 4000 && g.currentPhase() !== 'idle-os'; i++) {
    g.advanceBaseTick();
  }
  let ticks = 0;
  for (let round = 0; round < 3; round++) {
    for (const [template, scale] of jobs) {
      const before = g.completed;
      g.enqueue({ template, scale });
      const [key] = g.trayKeyIds();
      if (key !== undefined && !g.plugged) {
        g.plugKey(key);
      }
      while (g.completed === before) {
        g.advanceBaseTick();
        if (++ticks > 20_000) {
          throw new Error(`${template} never finished`);
        }
      }
    }
  }
  return ticks;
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
