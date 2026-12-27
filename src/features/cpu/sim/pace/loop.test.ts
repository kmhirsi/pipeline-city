import { describe, expect, it } from 'vitest';
import { Core } from '../core';
import { LoopWatch } from './loop';

const HEAD = 0x10_00;

const core = (): Core => new Core(0, new Uint8Array(1024));

/** The rounds that a thread does and the cycles that it sleeps in some rounds of a loop. */
function wait(w: LoopWatch, rounds: number, inEach: () => void = () => null): number {
  let slept = 0;
  for (let i = 0; i < rounds; i++) {
    inEach();
    w.again(HEAD);
    while (w.sleeps(8)) {
      slept += 8;
    }
  }
  return slept;
}

describe('a thread that waits in a loop', () => {
  it('sleeps when a round changes nothing, and longer the longer it waits', () => {
    const w = new LoopWatch(core());
    expect(wait(w, 2)).toBe(8);
    expect(wait(w, 10)).toBeLessThan(100);
    expect(wait(w, 100)).toBeGreaterThan(1000);
  });

  it('does not sleep while a register or a word of memory changes', () => {
    const c = core(),
      w = new LoopWatch(c);
    let n = 0;
    expect(
      wait(w, 50, () => {
        c.regs.fill(++n);
      }),
    ).toBe(0);
    expect(
      wait(w, 50, () => {
        w.wrote(0x1_00, 1);
      }),
    ).toBe(0);
  });

  it('sleeps though it takes a lock and gives it back in each round', () => {
    const w = new LoopWatch(core());
    const lock = (): void => {
      w.wrote(0x1_00, 1);
      w.wrote(0x1_00, -1);
    };
    expect(wait(w, 10, lock)).toBeGreaterThan(0);
  });

  it('wakes for an interrupt', () => {
    const c = core(),
      w = new LoopWatch(c);
    w.again(HEAD);
    w.again(HEAD);
    c.intc.raise(1);
    expect(w.sleeps(8)).toBe(false);
  });
});
