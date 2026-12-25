import { describe, expect, it } from 'vitest';
import { CounterWindow } from './window';

type Push = Parameters<CounterWindow['push']>;

function pushed(list: readonly Push[]): CounterWindow {
  const w = new CounterWindow();
  for (const args of list) {
    w.push(...args);
  }
  return w;
}

/** A window fed with `n` at each of the ticks. */
function fed(samples: readonly (readonly [tick: number, n: number])[]): CounterWindow {
  return pushed(samples.map(([tick, n]) => [{ tick, counts: { n } }]));
}

describe('CounterWindow', () => {
  it('has no rate before it has two samples', () => {
    const w = fed([[10, 500]]);
    expect([w.seconds, w.rate('n'), w.share('up')]).toStrictEqual([0, 0, 0]);
  });

  it('gives the same rate at every game speed', () => {
    const slow = fed([0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => [t, t * 12]));
    const fast = fed([0, 6, 13, 19, 26, 32, 38].map((t) => [t, t * 12]));
    expect([slow.rate('n'), slow.seconds, fast.rate('n'), fast.seconds]).toStrictEqual([12, 5, 12, 32]);
  });

  it('keeps its rate while the game is paused', () => {
    const w = fed([
      [0, 0],
      [1, 8],
      [2, 16],
      [2, 16],
      [2, 16],
    ]);
    expect([w.seconds, w.rate('n')]).toStrictEqual([2, 8]);
  });

  it.each([
    ['a counter that went down', [5, 3]],
    ['a tick that went back', [2, 200]],
    ['a gap that no snapshot covers', [500, 200]],
  ] as const)('starts again after %s', (_, next) => {
    const w = fed([[3, 90], [4, 100], next]);
    expect([w.seconds, w.rate('n')]).toStrictEqual([0, 0]);
  });

  it('starts again when a counter appears', () => {
    const w = pushed([[{ tick: 1, counts: {} }], [{ tick: 2, counts: { n: 9000 } }]]);
    expect(w.rate('n')).toBe(0);
  });

  it('keeps only the last sample when the mode changes', () => {
    const w = pushed([
      [{ tick: 1, counts: { n: 0 } }, 'idle'],
      [{ tick: 2, counts: { n: 5000 } }, 'idle'],
      [{ tick: 3, counts: { n: 5010 } }, 'running'],
    ]);
    expect([w.seconds, w.rate('n')]).toStrictEqual([1, 10]);
  });

  it('weighs a flag by the time of its step', () => {
    const w = pushed([
      [{ tick: 0, counts: {}, flags: { up: true } }],
      [{ tick: 1, counts: {}, flags: { up: false } }],
      [{ tick: 4, counts: {}, flags: { up: true } }],
    ]);
    expect(w.share('up')).toBe(0.75);
  });
});
