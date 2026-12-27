// A domain that rests must give exactly what it would give when it is stepped: the same work at the same tick, the same counts, the same phase.

import { describe, expect, it } from 'vitest';
import { must } from '../must';
import { Prng } from '../prng';
import { ClockScheduler } from './clock';

const RATES = [
  { mul: 1296, div: 1 },
  { mul: 7, div: 3 },
  { mul: 972, div: 1 },
  { mul: 0, div: 1 },
  { mul: 1, div: 5 },
];

/** Domains that do a unit of work a tick while they have some; the one in the middle hands out work to the others at random. */
function run(seed: number, rests: boolean): { log: string[]; ticks: number[] } {
  const s = new ClockScheduler();
  const rng = new Prng(seed);
  const work = RATES.map(() => 0);
  const seen = RATES.map(() => 0);
  const log: string[] = [];
  const give = (k: number): void => {
    s.wake(`d${k}`);
    work[k] = must(work[k], 'domain') + 1 + rng.nextInt(3);
  };
  for (const [k, rate] of RATES.entries()) {
    s.addDomain(`d${k}`, rate, {
      onTick: (tick) => {
        seen[k] = must(seen[k], 'domain') + 1;
        if (k === 2 && rng.nextInt(40) === 0) {
          give(rng.nextInt(RATES.length));
        }
        if (must(work[k], 'domain') > 0) {
          work[k] = must(work[k], 'domain') - 1;
          log.push(`${s.subTicks} d${k} ${tick}`);
        }
      },
      ...(rests && k !== 2 ? { resting: () => work[k] === 0 } : {}),
      onSkipped: (n) => {
        seen[k] = must(seen[k], 'domain') + n;
      },
    });
  }
  for (let t = 0; t < 12; t++) {
    if (t === 4) {
      s.setRate('d0', { mul: 10_368, div: 7 });
    }
    if (t === 6) {
      s.schedule('d1', 2, () => {
        log.push(`${s.subTicks} event`);
      });
    }
    if (t === 8) {
      give(4);
    }
    s.advanceBaseTick();
    expect(RATES.map((_, k) => s.ticks(`d${k}`))).toStrictEqual(seen);
  }
  return { log, ticks: RATES.map((_, k) => s.ticks(`d${k}`)) };
}

describe('clock domains that rest', () => {
  it('do the same work at the same time as domains that are stepped', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(run(seed, true)).toStrictEqual(run(seed, false));
    }
  });

  it('are not called while they rest', () => {
    const s = new ClockScheduler();
    const calls = { ticks: 0, skipped: 0 };
    s.addDomain(
      'card',
      { mul: 5000, div: 1 },
      {
        onTick: () => {
          calls.ticks++;
        },
        resting: () => true,
        onSkipped: (n) => {
          calls.skipped += n;
        },
      },
    );
    s.advanceBaseTick();
    expect(calls).toStrictEqual({ ticks: 0, skipped: 5000 });
  });
});
