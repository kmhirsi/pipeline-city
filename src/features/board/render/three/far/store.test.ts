// The far PCs' store: a model is made over frames, shared, and freed once no PC has its parts.
import { describe, expect, it, vi } from 'vitest';
import type { FarModel } from './model';
import { FarStore } from './store';

const isModel = (x: unknown): x is FarModel => typeof x === 'object' && x !== null && 'dispose' in x;

/** A model that only knows if it is used. */
function model(idle = true) {
  const m: unknown = { idle, dispose: vi.fn<() => void>() };
  if (!isModel(m)) {
    throw new Error('not a model');
  }
  return m;
}

/** A making that waits for `waits` frames, then gives `m`. */
function making(m: FarModel, waits = 0) {
  const drop = vi.fn<() => void>();
  function* steps(): Generator<unknown, FarModel> {
    for (let i = 0; i < waits; i++) {
      yield 'wait';
    }
    yield;
    return m;
  }
  return { steps: steps(), drop };
}

function* fails(): Generator<unknown, FarModel> {
  yield;
  throw new Error('no worker');
}

describe('the store of the far PCs', () => {
  it('makes a model over frames: a wait ends the frame', () => {
    const s = new FarStore(vi.fn<() => void>()),
      m = model();
    s.start('a', making(m, 2));
    s.step();
    s.step();
    expect([s.busy, s.get('a')]).toStrictEqual([true, null]);
    s.step();
    expect([s.busy, s.get('a')]).toStrictEqual([false, m]);
  });

  it('keeps one idle model while a PC stands, and none after', () => {
    const gone = vi.fn<() => void>(),
      s = new FarStore(gone),
      [a, b, used] = [model(), model(), model(false)];
    for (const [key, m] of [
      ['a', a],
      ['b', b],
      ['c', used],
    ] as const) {
      s.start(key, making(m));
      s.step();
    }
    s.prune(new Set(['d']));
    expect([s.has('a'), s.has('b'), s.has('c')]).toStrictEqual([false, true, true]);
    expect(gone).toHaveBeenCalledWith(a);
    s.prune(new Set());
    expect([s.has('b'), s.has('c')]).toStrictEqual([false, true]);
  });

  it('frees what was taken for a model that is not wanted any more, or that fails', () => {
    const s = new FarStore(vi.fn<() => void>()),
      off = making(model(), 5),
      quiet = vi.spyOn(console, 'warn').mockImplementation(() => {
        // it fails on purpose
      }),
      bad = vi.fn<() => void>();
    s.start('a', off);
    s.step();
    s.stop();
    expect(off.drop).toHaveBeenCalledOnce();
    expect(s.has('a')).toBe(false);
    s.start('b', {
      steps: fails(),
      drop: bad,
    });
    s.step();
    expect(bad).toHaveBeenCalledOnce();
    expect([s.busy, s.has('b'), s.get('b')]).toStrictEqual([false, true, null]);
    quiet.mockRestore();
  });
});
