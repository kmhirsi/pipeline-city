// The hands that move a part's cables together (`handpool.ts`).
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { HandPool } from './handpool';

/** A hand that is idle, and counts its calls. */
const idle = () => ({
  kind: null,
  cancel: vi.fn<() => void>(),
  frame: vi.fn<() => void>(),
  pullOut: vi.fn<() => Promise<boolean>>(),
  stow: vi.fn<() => Promise<boolean>>(),
  feed: vi.fn<() => Promise<boolean>>(),
});

describe('the hands of a part that moves', () => {
  it('gives each cable that moves at the same time a hand of its own, and uses a free one again', async () => {
    const first = idle(),
      made: ReturnType<typeof idle>[] = [],
      used: unknown[] = [];
    const pool = new HandPool(first, () => {
      const h = idle();
      made.push(h);
      return h;
    });
    const step = async (h: unknown): Promise<void> => {
      used.push(h);
      await Promise.resolve();
    };
    await Promise.all([pool.use(step), pool.use(step)]);
    await pool.use(step);
    expect(made).toHaveLength(1);
    expect(used).toStrictEqual([first, made[0], first]);
  });

  it('frames the hands beside the first one, and lets go of the ones at work alone', () => {
    const first = idle(),
      second = idle(),
      pool = new HandPool(first, () => second),
      cam = new PerspectiveCamera(),
      { promise } = Promise.withResolvers<boolean>();
    first.stow.mockReturnValue(promise);
    second.stow.mockReturnValue(promise);
    void pool.use(async (h) => h.stow('atx'));
    void pool.use(async (h) => h.stow('cpu'));
    pool.frame(0.1, cam, 2);
    expect(first.frame).not.toHaveBeenCalled();
    expect(second.frame).toHaveBeenCalledWith(0.1, cam, 2);
    pool.cancel();
    expect(first.cancel).toHaveBeenCalledOnce();
    expect(second.cancel).toHaveBeenCalledOnce();
  });

  it('leaves the hand alone that the player holds a plug with', async () => {
    const held = { ...idle(), kind: 'atx24' },
      helper = idle(),
      used: unknown[] = [],
      pool = new HandPool(held, () => helper);
    await pool.use(async (h) => {
      used.push(h);
      await Promise.resolve();
    });
    expect(used).toStrictEqual([helper]);
  });
});
