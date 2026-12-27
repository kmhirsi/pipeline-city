// A business whose machines out of view run at a learned pace (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"). The player looks at one
// machine and then at another, at any moment. No job is lost, paid twice or answered wrongly, and the same looks give the same save.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Prng } from '@/core/sim/prng';
import { generate, runReference } from '../../features/jobs/sim/gen';
import { benchFleet, Crowd, warm } from './fleetBench';
import { ROWS } from './fleetBenchRows';
import type { Game } from './game';

const TICKS = 900;
const SEED = 7;

interface Run {
  /** The jobs that were delivered, in turn. */
  ids: number[];
  /** Those whose result is not the one of the reference interpreter. */
  wrong: string[];
  /** The part of the ticks that the machines ran paced. */
  paced: number;
  save: string;
}

/** Notes each delivery of the machines. */
function follow(first: Game, run: Run): void {
  for (const g of first.biz.machines) {
    const deliver = g.deliver.bind(g);
    g.deliver = (key, how) => {
      run.ids.push(key.id);
      const { text } = runReference(generate(key.template, key.seed, { scale: key.scale }));
      if (key.result === '' || !text.includes(key.result.trim())) {
        run.wrong.push(`${key.template}: ${key.result} for ${text}`);
      }
      return deliver(key, how);
    };
  }
}

/** The player goes to the other machine: the worker reads it before and after (worker/host.ts), and it has done the same work. */
function look(first: Game): void {
  const { biz } = first;
  biz.focus = 3 - biz.focus;
  const g = biz.inView,
    before = structuredClone(g.snapshot());
  g.pacer.show();
  const after = structuredClone(g.snapshot());
  const seen = ({ cycle, display, counters }: typeof after): unknown => [cycle, display, counters['retired']];
  expect(seen(after)).toStrictEqual(seen(before));
}

/** Two machines with all the work they can do, while the player looks at one or the other for 1 to `longest` ticks. */
function runLookedAt(row: string, longest: number): Run {
  const first = benchFleet(must(ROWS.find((r) => r.name === row)?.rigs, 'the row'), SEED),
    crowd = new Crowd(first),
    looks = new Prng(SEED),
    run: Run = { ids: [], wrong: [], paced: 0, save: '' };
  warm(first, crowd);
  follow(first, run);
  let next = 0;
  for (let t = 0; t < TICKS; t++) {
    if (t === next) {
      look(first);
      next = t + 1 + looks.nextInt(longest);
    }
    crowd.step();
    first.advanceBaseTick();
  }
  const ticks = first.biz.machines.map((g) => g.pacer.ticks);
  run.paced = ticks.reduce((n, x) => n + x.paced, 0) / ticks.reduce((n, x) => n + x.all, 0);
  run.save = JSON.stringify(first.toSave());
  return run;
}

describe('a business that the player looks at in turns', () => {
  it.each([
    ['two at 14', 3],
    ['two at 14', 60],
    ['a server beside a PC', 60],
  ])(
    'gives every job its right answer once: %s, looks of up to %i ticks',
    (row, longest) => {
      const run = runLookedAt(row, longest);
      expect(run.wrong).toStrictEqual([]);
      expect(new Set(run.ids).size).toBe(run.ids.length);
      expect(run.ids.length).toBeGreaterThan(40);
      expect(run.paced).toBeGreaterThan(0.1);
      expect(runLookedAt(row, longest)).toStrictEqual(run);
    },
    120_000,
  );
});
