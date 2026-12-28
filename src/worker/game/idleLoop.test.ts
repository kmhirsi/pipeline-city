// The idle loop of a machine out of view is counted, not run (core/sim/spin.ts). The business must not notice: the same save, the same RAM and the same cycles in every
// tick, while jobs come in waves and the player looks at one machine and then at the other.

import { describe, expect, it, vi } from 'vitest';
import { must } from '@/core/sim/must';
import { benchFleet, Crowd, warm } from './fleetBench';
import { ROWS } from './fleetBenchRows';
import type { Game } from './game';

const TICKS = 480;
/** The clients come all at once, in this tick: the machines work through them and idle again, not at the same time. */
const WAVE = 40;

interface Run {
  first: Game;
  crowd: Crowd;
}

function start(count: boolean): Run {
  const first = benchFleet(must(ROWS.find((r) => r.name === 'two at 14')?.rigs, 'the row'));
  first.biz.pacing = false; // the pipelines run, in view and out of view
  if (!count) {
    for (const g of first.biz.machines) {
      Object.defineProperty(g.machine.spin, 'on', { get: () => false, set: vi.fn<(on: boolean) => void>() });
    }
  }
  warm(first, null);
  return { first, crowd: new Crowd(first) };
}

function step({ first, crowd }: Run, t: number): void {
  if (t === WAVE) {
    crowd.step();
  } else {
    crowd.serve();
  }
  if (t % 60 === 0) {
    first.biz.focus = first.biz.focus === 1 ? 2 : 1;
  }
  first.advanceBaseTick();
}

const cycles = ({ first }: Run): unknown =>
  first.biz.machines.map((g) => g.machine.cores.map((c) => [c.engine?.cycle, c.intc.parkedCycles, c.intc.taken]));

describe('a business with machines that idle', () => {
  it('is the same whether their idle loop is counted or run', () => {
    const counted = start(true),
      full = start(false);
    for (let t = 1; t <= TICKS; t++) {
      step(counted, t);
      step(full, t);
      expect(cycles(counted)).toStrictEqual(cycles(full));
    }
    expect(counted.first.toSave()).toStrictEqual(full.first.toSave());
    for (const [i, g] of counted.first.biz.machines.entries()) {
      const other = must(full.first.biz.machines[i], 'the machine');
      expect(g.machine.ram.every((x, k) => x === other.machine.ram[k])).toBe(true);
      expect(g.machine.spin.skipped).toBeGreaterThan(20_000);
      expect(other.machine.spin.skipped).toBe(0);
    }
    expect(counted.first.completed).toBeGreaterThan(5);
  }, 60_000);
});
