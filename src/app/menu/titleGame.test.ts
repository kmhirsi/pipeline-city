// The saved game behind the main menu (`titleGame.ts`): it starts with the page, its clock holds, Continue lets it go, and the way back holds it again.
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { crashReport } from '@/worker/crash';
import { Game } from '@/worker/game/game';
import type { SaveV1 } from '@/worker/protocol';
import { booted } from '../boot';
import { dropFirst, showTitle, worldHooks } from '../firstSnapshot';
import { machinesView, opensAt } from '../machinesView';
import { autosaveOffer, behindMenu, crash, DEFAULT_SPEED, leaving, played, snapshot, speed, starting } from '../store';
import { stopWorker } from '../simRun';
import { continueGame, leaveSim, loadTitle, newGameScreen, startTitle } from './titleGame';

interface Sent {
  type: string;
  speed?: number;
}

class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = false;
  sent: Sent[] = [];
  constructor() {
    FakeWorker.made.push(this);
  }
  postMessage(m: Sent): void {
    this.sent.push(m);
  }
  terminate(): void {
    this.terminated = true;
  }
  /** The last speed the sim was told. */
  speed(): number | undefined {
    return this.sent.findLast((m) => m.type === 'setSpeed')?.speed;
  }
}

const game = new Game({ seed: 7 });
/** A save whose PC has run. */
const save = (): SaveV1 => {
  const s = game.toSave();
  return { ...s, progress: { ...s.progress, poweredOn: true } };
};

const worker = (): FakeWorker => {
  const w = FakeWorker.made.at(-1);
  assert.exists(w);
  return w;
};
/** The sim sends a snapshot. */
const shows = (phase: ReturnType<typeof game.snapshot>['phase'] = 'off'): void => {
  worker().onmessage?.({
    data: { type: 'snapshot', machine: 1, machines: [], snapshot: { ...game.snapshot(), phase } },
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn<() => void>(), removeItem: vi.fn<() => void>() });
  FakeWorker.made = [];
  booted.value = true;
  autosaveOffer.value = save();
});

afterEach(() => {
  stopWorker();
  dropFirst();
  autosaveOffer.value = null;
  leaving.value = false;
  worldHooks.prepare = null;
  worldHooks.drop = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The saved game stands behind the menu, its PC up to its mark. */
async function title(): Promise<void> {
  startTitle();
  shows();
  await vi.advanceTimersByTimeAsync(0);
  shows('posting');
}

describe('the saved game behind the menu', () => {
  it('starts, boots its PC and then holds its clock; no game is played', async () => {
    startTitle();
    shows();
    await vi.advanceTimersByTimeAsync(0);
    expect(worker().sent).toContainEqual({ type: 'powerButton' });
    expect(worker().speed()).toBeGreaterThan(0);
    shows('posting');
    expect(worker().speed()).toBe(0);
    expect(behindMenu.value).toBe(true);
    expect(played.value).toBeNull();
  });

  it('boots the PC of a save that shows a server, not the server', async () => {
    const pc = { ...game.machineSummary(), phase: 'off' as const },
      server = { ...pc, id: 2 },
      sees = (phase: 'off' | 'posting'): void =>
        worker().onmessage?.({
          data: { type: 'snapshot', machine: 2, machines: [{ ...pc, phase }, server], snapshot: game.snapshot() },
        });
    startTitle();
    sees('off');
    await vi.advanceTimersByTimeAsync(0);
    expect(worker().sent).toContainEqual({ type: 'powerButton' });
    sees('off');
    expect(worker().speed()).toBeGreaterThan(0);
    sees('posting');
    expect(worker().speed()).toBe(0);
  });

  it('starts the other machines too, after the PC on the desk', async () => {
    await title();
    expect(worker().sent.map((m) => m.type)).not.toContain('powerAll');
    autosaveOffer.value = {
      ...save(),
      fleet: { nextId: 4, firstName: 'PC 1', clientRng: null, ports: {}, focus: 1 },
    };
    await title();
    const sent = worker().sent.map((m) => m.type);
    expect(sent.indexOf('powerAll')).toBeGreaterThan(sent.indexOf('powerButton'));
  });

  it('leaves a PC that has never run as it is', async () => {
    autosaveOffer.value = game.toSave();
    await title();
    expect(worker().sent.map((m) => m.type)).not.toContain('powerButton');
  });

  it('needs a save', async () => {
    autosaveOffer.value = null;
    await expect(loadTitle()).resolves.toBeNull();
    expect(FakeWorker.made).toHaveLength(0);
  });

  it('does not hold the first room for ever: the wait ends when the sim says nothing', async () => {
    const up = loadTitle();
    await vi.advanceTimersByTimeAsync(5000);
    await expect(up).resolves.toBeNull();
  });
});

/** The page loads: the first room hears of the game, which does not show yet. */
async function loads(): Promise<void> {
  booted.value = false;
  const up = loadTitle();
  shows();
  await expect(up).resolves.toMatchObject({ phase: 'off' });
  expect(snapshot.value).toBeNull();
}

describe('the saved game as the page loads', () => {
  it('shows after the room, and its PC boots then', async () => {
    await loads();
    expect(worker().sent.map((m) => m.type)).not.toContain('powerButton');
    showTitle();
    await vi.advanceTimersByTimeAsync(0);
    expect(snapshot.value).not.toBeNull();
    expect(worker().sent).toContainEqual({ type: 'powerButton' });
  });

  it('Continue waits for it, then plays it at the speed of a game with its PC on', async () => {
    await loads();
    continueGame(save());
    expect(starting.value).toBe(true);
    showTitle();
    booted.value = true;
    await vi.advanceTimersByTimeAsync(0);
    expect(played.value).not.toBeNull();
    expect(starting.value).toBe(false);
    expect(worker().sent).toContainEqual({ type: 'powerButton' });
    expect(worker().speed()).toBe(DEFAULT_SPEED);
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('comes before the room of a new game, which is made ready after it while the player still chooses', async () => {
    startTitle(); // (the player came back from a game that has crashed: nothing of it stands)
    const prepare = vi.fn<NonNullable<typeof worldHooks.prepare>>(async () => {
      /* nothing to build */
    });
    worldHooks.prepare = prepare;
    shows();
    newGameScreen(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare.mock.calls.map(([s]) => s === null)).toStrictEqual([false, true]);
    newGameScreen(false);
  });
});

describe('Continue', () => {
  it('is that same game: its clock runs, and nothing starts again', async () => {
    await title();
    continueGame(save());
    expect(played.value).not.toBeNull();
    expect(worker().speed()).toBeGreaterThan(0);
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('before the game stands waits for it', async () => {
    startTitle();
    continueGame(save());
    expect(starting.value).toBe(true);
    shows();
    await vi.advanceTimersByTimeAsync(0);
    expect(played.value).not.toBeNull();
    expect(starting.value).toBe(false);
    expect(worker().sent).toContainEqual({ type: 'powerButton' });
    expect(worker().speed()).toBe(speed.value); // (not the speed of the boot behind the menu)
  });

  it('starts the save anew when the game behind the menu has crashed', async () => {
    await title();
    crash.value = crashReport(null, new Error('stopped'));
    continueGame(save());
    expect(FakeWorker.made).toHaveLength(2);
  });
});

const atServer = (): SaveV1 => ({
  ...save(),
  fleet: { nextId: 4, firstName: 'PC 1', clientRng: null, ports: {}, focus: 3 },
});
/** What the sim was told of the machine in view. */
const focused = (): unknown[] => worker().sent.filter((m) => m.type === 'focus');

describe('a game that was saved with another machine in view', () => {
  it('stands behind the menu with its first PC, and opens at that machine', async () => {
    autosaveOffer.value = atServer();
    await title();
    expect(worker().sent[0]).toMatchObject({ type: 'init', save: { fleet: { focus: 1 } } });
    expect(focused()).toStrictEqual([]);
    continueGame(atServer());
    expect(focused()).toStrictEqual([{ type: 'focus', machine: 3 }]);
  });

  it('is left with that machine in the save, and Continue goes back to it', async () => {
    await title();
    continueGame(save());
    machinesView.value = { inView: 3, machines: [] };
    leaveSim();
    const kinds = worker().sent.map((m) => m.type);
    expect(kinds.lastIndexOf('requestSave')).toBeLessThan(kinds.lastIndexOf('focus'));
    expect(opensAt.value).toBe(3);
  });
});

describe('the way back to the menu', () => {
  it('saves the game, then holds it behind the menu', async () => {
    await title();
    continueGame(save());
    leaveSim();
    expect(leaving.value).toBe(true);
    worker().onmessage?.({ data: { type: 'saved', save: save() } });
    await vi.advanceTimersByTimeAsync(400);
    expect(leaving.value).toBe(false);
    expect(played.value).toBeNull();
    expect(snapshot.value).not.toBeNull();
    expect(worker().speed()).toBe(0);
    expect(worker().terminated).toBe(false);
  });

  it('a sim that does not answer is stopped, and the last save takes its place', async () => {
    await title();
    continueGame(save());
    leaveSim();
    await vi.advanceTimersByTimeAsync(2000);
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    expect(played.value).toBeNull();
  });
});

describe('the New game screen', () => {
  it('has the new room made ready beside the saved game, and lets it go when the player goes back', async () => {
    await title();
    const prepare = vi.fn<NonNullable<typeof worldHooks.prepare>>(async () => {
        /* nothing to build */
      }),
      drop = vi.fn<() => void>();
    worldHooks.prepare = prepare;
    worldHooks.drop = drop;
    newGameScreen(true);
    expect(prepare).toHaveBeenCalledExactlyOnceWith(null, 1);
    expect(snapshot.value).not.toBeNull();
    newGameScreen(false);
    expect(drop).toHaveBeenCalledOnce();
  });
});
