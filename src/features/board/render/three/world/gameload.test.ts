// A game's world built beside the title's (or the title's beside a game's), and taken at the first snapshot (`gameload.ts`, `gamewait.ts`).
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshot, starting } from '@/app/store';
import { machineKey } from '../machine3d';
import { roomAt } from './build';
import { prepareGame } from './gameload';
import { gameReady, gameWaits } from './gamewait';
import { twoPcs } from './pcs.testkit';
import type { ShellBuild } from './shellbuild';
import type { Snapshot } from './types';
import type * as worldTypes from './world';

type Core = worldTypes.Core;

/** What the build of a world makes, and how it ends. */
const build = vi.hoisted(() => ({ machine: null as unknown, wait: Promise.resolve() }));
vi.mock(import('./shellmake'), () => ({
  makeShell: async (_: Core, { b }: { b: ShellBuild }): Promise<void> => {
    Object.assign(b, { machine: build.machine });
    await build.wait;
    Object.assign(b, { state: b.state === 'dropped' ? 'dropped' : 'built' });
  },
}));
vi.mock(import('./build'), async (orig) => ({ ...(await orig()), uncheap: vi.fn<() => void>() }));

/** The world of a title: PC 1's machine stands, PC 2 does not. */
function title() {
  const w = twoPcs();
  w.c.held.inGame = false;
  w.c.held.others = [];
  build.machine = w.two;
  return { ...w, key: roomAt(w.s2).key };
}

describe('the world of a game that starts', () => {
  beforeEach(() => {
    build.wait = Promise.resolve();
  });
  afterEach(() => {
    starting.value = false;
    snapshot.value = null;
  });

  it('is built beside the title, and taken once by the first snapshot', async () => {
    const { c, s2, key, two } = title();
    await prepareGame(c, s2, 1);
    const b = gameReady(c, s2, key);
    expect(b).toMatchObject({ key, mk: machineKey(s2), state: 'built', machine: two });
    expect(c.held.game).toBeNull();
    expect(gameReady(c, s2, key)).toBeNull();
  });

  it('is freed when the first snapshot is of other tiers', async () => {
    const { c, s, s2, calls } = title();
    await prepareGame(c, s2, 1);
    expect(gameReady(c, s, roomAt(s).key)).toBeNull();
    expect(c.held.game).toBeNull();
    expect(calls.two.dispose).toHaveBeenCalledOnce();
  });

  it('is freed when another game takes its place while it builds', async () => {
    const { c, s, s2, calls } = title(),
      { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers();
    build.wait = promise;
    const first = prepareGame(c, s2, 1),
      { game } = c.held;
    assert(game !== null);
    const second = prepareGame(c, s, 1);
    expect(game.state).toBe('dropped');
    resolve();
    await Promise.all([first, second]);
    expect(calls.two.dispose).toHaveBeenCalledOnce();
    expect(c.held.game).toMatchObject({ key: roomAt(s).key, state: 'built' });
  });

  it.each([
    ['the picture that stands still links', 1, false],
    ['the save opens at the second PC', 2, true],
  ])('is not built beforehand when %s', async (_, inView, warmed) => {
    const { c, s2 } = title();
    c.held.warmed = warmed;
    await prepareGame(c, s2, inView);
    expect(c.held.game).toBeNull();
  });
});

describe('the world between two games', () => {
  afterEach(() => {
    starting.value = false;
    snapshot.value = null;
  });

  it('the title is built while the game goes on, and taken when the game is over', async () => {
    const { c, s } = twoPcs(),
      none: Snapshot | null = null,
      { key } = roomAt(none);
    await prepareGame(c, none, 1);
    expect(gameReady(c, s, roomAt(s).key)).toBeNull();
    expect(c.held.game).not.toBeNull();
    expect(gameReady(c, none, key)).toMatchObject({ key, state: 'built' });
  });

  it('the world of the last game stands until the next one shows, without its second PC', () => {
    const { c, one, calls } = twoPcs();
    starting.value = true;
    expect(gameWaits(c, null)).toBe(true);
    expect(c.held).toMatchObject({ machine: one, inGame: false, others: [], snap: null });
    expect(calls.two.dispose).toHaveBeenCalledOnce();
  });

  it('nothing waits when no game starts', () => {
    const { c, still } = twoPcs();
    expect(gameWaits(c, null)).toBe(false);
    expect(c.held).toMatchObject({ inGame: true, others: [still] });
  });
});
