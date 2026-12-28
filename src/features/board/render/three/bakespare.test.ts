import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';
import { whenRested } from './bakespare';

describe('the rest after the bakes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('comes once, a while after the last bake, with each drawing once and none that is gone', () => {
    const rests: Container[][] = [],
      baked = whenRested((all) => {
        rests.push([...all]);
      }),
      [a, b, gone] = [new Container(), new Container(), new Container()];
    baked(a);
    baked(gone);
    vi.advanceTimersByTime(1500);
    baked(b);
    baked(a);
    gone.destroy();
    vi.advanceTimersByTime(1500);
    expect(rests, 'a bake puts the rest off').toStrictEqual([]);
    vi.advanceTimersByTime(1000);
    expect(rests).toHaveLength(1);
    expect(new Set(rests[0])).toStrictEqual(new Set([a, b]));
    expect(rests[0]).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    expect(rests).toHaveLength(1);
  });
});
