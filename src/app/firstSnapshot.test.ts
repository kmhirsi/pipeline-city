import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { booted } from './boot';
import { dropFirst, firstWaits, newRoomAside, showWhenBuilt, standIn, titleFirst, worldHooks } from './firstSnapshot';

type First = Parameters<typeof showWhenBuilt>[0];

const message = (money: number): First => ({
  type: 'snapshot',
  machine: 1,
  machines: [],
  snapshot: snap({ money }),
});

/** A 3D world that builds until `built` is called. */
function world() {
  const { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers(),
    prepare = vi.fn<NonNullable<typeof worldHooks.prepare>>(async () => promise);
  worldHooks.prepare = prepare;
  return {
    prepare,
    built: async (): Promise<void> => {
      resolve();
      const turn: PromiseWithResolvers<void> = Promise.withResolvers();
      setTimeout(turn.resolve, 0);
      await turn.promise;
    },
  };
}

describe('the first snapshot of a game', () => {
  const show = vi.fn<(m: First) => void>();
  beforeEach(() => {
    booted.value = true;
    show.mockClear();
  });
  afterEach(() => {
    dropFirst();
    worldHooks.prepare = null;
    booted.value = false;
  });

  it('shows at once with no 3D world', () => {
    const m = message(1);
    showWhenBuilt(m, true, show);
    expect(show).toHaveBeenCalledExactlyOnceWith(m);
  });

  it('waits until the world is built; the newest one shows then', async () => {
    const w = world(),
      first = message(1),
      last = message(2);
    showWhenBuilt(first, true, show);
    showWhenBuilt(last, true, show);
    expect(w.prepare).toHaveBeenCalledExactlyOnceWith(first.snapshot, 1);
    expect(show).not.toHaveBeenCalled();
    await w.built();
    expect(show).toHaveBeenCalledExactlyOnceWith(last);
  });

  it('is the only one that waits', () => {
    const w = world(),
      m = message(3);
    showWhenBuilt(m, false, show);
    expect(show).toHaveBeenCalledExactlyOnceWith(m);
    expect(w.prepare).not.toHaveBeenCalled();
  });

  it('of a game that has ended meanwhile never shows', async () => {
    const w = world();
    showWhenBuilt(message(1), true, show);
    dropFirst();
    await w.built();
    expect(show).not.toHaveBeenCalled();
  });

  it('of the game behind the menu is heard at once, and shows when the page has loaded and its world is built', async () => {
    booted.value = false;
    const w = world(),
      m = message(4),
      heard = vi.fn<Parameters<typeof titleFirst>[0]>();
    titleFirst(heard);
    showWhenBuilt(m, true, show);
    standIn.value = true;
    expect(heard).toHaveBeenCalledExactlyOnceWith(m.snapshot);
    expect(w.prepare).not.toHaveBeenCalled();
    booted.value = true;
    await vi.waitFor(() => {
      expect(w.prepare).toHaveBeenCalledOnce();
    });
    expect(firstWaits()).toBe(true);
    await w.built();
    expect(show).toHaveBeenCalledExactlyOnceWith(m);
    expect(standIn.value).toBe(false);
    expect(firstWaits()).toBe(false);
  });

  it('keeps the room of a new game waiting', () => {
    const w = world();
    showWhenBuilt(message(5), true, show);
    newRoomAside(true);
    expect(w.prepare).toHaveBeenCalledOnce();
  });

  it('the room of a new game is made ready while the player chooses, and goes when the player goes back', () => {
    const w = world(),
      drop = vi.fn<() => void>();
    worldHooks.drop = drop;
    newRoomAside(true);
    expect(w.prepare).toHaveBeenCalledExactlyOnceWith(null, 1);
    expect(drop).not.toHaveBeenCalled();
    newRoomAside(false);
    expect(drop).toHaveBeenCalledOnce();
    worldHooks.drop = null;
  });
});
