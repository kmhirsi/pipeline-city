/* oxlint-disable import/max-dependencies -- the saves meet the menu, the worker and the store */
// The browser's saves: a damaged one is kept and costs no other save, a full storage is said once, and two tabs do not write over each other.
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../worker/game/game';
import { parseSave } from '../worker/game/save';
import type { SaveV1 } from '../worker/protocol';
import { booted } from './boot';
import { behindMenu, crash, snapshot } from './gameSignals';
import { continueGame } from './menu/titleGame';
import { exportDamaged } from './saveFiles';
import * as saved from './savedGames';
import { lastError } from './say';
import { saveWhenHidden, stopWorker } from './simRun';
import { loadGame, startNewGame } from './store';

const AUTO = 'pipeline-city.autosave',
  PREVIOUS = 'pipeline-city.previous';

const mem = new Map<string, string>();
let room = Infinity;

class FakeWorker {
  static made: FakeWorker[] = [];
  sent: { type: string; save?: SaveV1 | null }[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: unknown = null;
  terminate = vi.fn<() => void>();
  constructor() {
    FakeWorker.made.push(this);
  }
  postMessage(m: { type: string }): void {
    this.sent.push(m);
  }
}
const worker = (): FakeWorker => {
  const w = FakeWorker.made.at(-1);
  assert.exists(w);
  return w;
};

/** The page's events, as the browser sends them. */
const heard: Record<string, (e: unknown) => void> = {};
const listen = (type: string, f: (e: unknown) => void): void => {
  heard[type] = f;
};
const page = { hidden: false, addEventListener: listen };
/** Another tab writes a key. */
const otherTab = (key: string, newValue: string): void => {
  mem.set(key, newValue);
  heard['storage']?.({ key, newValue });
};

const base = new Game({ seed: 3 }).toSave();
const save = (baseTick: number): SaveV1 => ({ ...base, baseTick });
const text = (baseTick: number): string => JSON.stringify(save(baseTick));
const tickAt = (key: string): number => parseSave(JSON.parse(mem.get(key) ?? '')).baseTick;

/** A new tab opens. */
function open(): void {
  saved.loadAutosaveOffer();
  saved.loadPreviousOffer();
}
const plays = (): void => {
  behindMenu.value = false;
  snapshot.value = new Game({ seed: 3 }).snapshot();
};

beforeEach(() => {
  vi.useFakeTimers();
  mem.clear();
  room = Infinity;
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('window', { addEventListener: listen });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > room) {
        throw new DOMException('full', 'QuotaExceededError');
      }
      mem.set(k, v);
    },
    removeItem: (k: string) => void mem.delete(k),
  });
  FakeWorker.made = [];
  booted.value = true;
  lastError.value = null;
  saved.damagedSave.value = null;
  page.hidden = false;
  vi.stubGlobal('document', page);
  saved.savesHere();
  saved.watchTabs();
});

afterEach(() => {
  stopWorker();
  crash.value = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a save that cannot be opened', () => {
  it.each([
    ['cut', text(5000).slice(0, 900)],
    ['of a newer version', JSON.stringify({ ...save(5000), version: 99 })],
  ])('(%s) is kept, the player hears it once, and the previous save stays through a new game', (_, bad) => {
    mem.set(AUTO, bad);
    mem.set(PREVIOUS, text(9000));
    open();
    saved.tellDamaged();
    expect(lastError.value).toMatch(/cannot be opened.*It is kept.*Your other saves are safe/u);
    expect(saved.autosaveOffer.value).toBeNull();
    expect(saved.previousOffer.value?.baseTick).toBe(9000);
    startNewGame();
    saved.autosave(save(10));
    expect(tickAt(PREVIOUS)).toBe(9000);
    expect(saved.damagedSave.value).toBe(bad);
    lastError.value = null;
    open();
    saved.tellDamaged();
    expect([lastError.value, saved.damagedSave.value]).toStrictEqual([null, bad]);
  });

  it('comes back by itself when this version can open it', () => {
    mem.set(`${AUTO}.damaged`, text(5000));
    open();
    expect(saved.autosaveOffer.value?.baseTick).toBe(5000);
    expect([tickAt(AUTO), mem.has(`${AUTO}.damaged`)]).toStrictEqual([5000, false]);
  });

  it('stays when the browser refuses the download', () => {
    mem.set(AUTO, 'not a save');
    open();
    exportDamaged(); // (no page here: the download fails)
    expect(saved.damagedSave.value).toBe('not a save');
    expect(lastError.value).toMatch(/could not be saved/u);
    saved.dropDamaged();
    open();
    expect(saved.damagedSave.value).toBeNull();
  });
});

describe('the previous save', () => {
  it('is not lost to a second new game after a minute', () => {
    mem.set(AUTO, text(50_000));
    startNewGame();
    saved.autosave(save(200));
    startNewGame();
    expect(tickAt(PREVIOUS)).toBe(50_000);
    saved.autosave(save(3000));
    startNewGame();
    expect(tickAt(PREVIOUS)).toBe(3000);
  });

  it('changes places with the autosave when the player goes back to it, and both are in the storage at once', () => {
    mem.set(AUTO, text(8000));
    mem.set(PREVIOUS, text(50_000));
    open();
    const { value } = saved.previousOffer;
    assert.exists(value);
    loadGame(value);
    expect([tickAt(AUTO), tickAt(PREVIOUS)]).toStrictEqual([50_000, 8000]);
    expect(worker().sent[0]?.save?.baseTick).toBe(50_000);
  });
});

describe('the autosave', () => {
  it('says once that the storage is full, and again after it worked', () => {
    room = 100;
    saved.autosave(save(1));
    expect(lastError.value).toMatch(/storage is full or blocked.*Export the game/u);
    lastError.value = null;
    saved.autosave(save(2));
    expect(lastError.value).toBeNull();
    room = Infinity;
    saved.autosave(save(3));
    room = 100;
    saved.autosave(save(4));
    expect(lastError.value).not.toBeNull();
    expect(tickAt(AUTO)).toBe(3);
  });

  it('is written when the player leaves the page, and not from the menu', () => {
    page.hidden = true;
    saveWhenHidden();
    startNewGame();
    const asked = (): number => worker().sent.filter((m) => m.type === 'requestSave').length;
    heard['visibilitychange']?.({});
    expect(asked()).toBe(0);
    plays();
    heard['visibilitychange']?.({});
    expect(asked()).toBe(1);
    worker().onmessage?.({ data: { type: 'saved', save: save(777) } });
    expect(tickAt(AUTO)).toBe(777);
    page.hidden = false;
    heard['visibilitychange']?.({});
    expect(asked()).toBe(1);
  });
});

describe('two tabs', () => {
  it('the tab where the player started last writes, and the other one says that it does not', () => {
    startNewGame();
    plays();
    saved.autosave(save(100));
    page.hidden = true;
    otherTab('pipeline-city.tab', 'other');
    expect(lastError.value).toBeNull();
    page.hidden = false;
    heard['visibilitychange']?.({});
    expect(lastError.value).toMatch(/another tab/u);
    otherTab(AUTO, text(5000));
    saved.autosave(save(140));
    expect(tickAt(AUTO)).toBe(5000);
  });

  it('Continue in a menu that stood aside goes on with the newer game, not with its own old one', () => {
    mem.set(AUTO, text(100));
    open();
    behindMenu.value = true;
    const { value } = saved.autosaveOffer;
    assert.exists(value);
    otherTab('pipeline-city.tab', 'other');
    otherTab(AUTO, text(90_000));
    expect(saved.autosaveOffer.value?.baseTick).toBe(90_000);
    continueGame(value);
    expect(worker().sent[0]?.save?.baseTick).toBe(90_000);
    saved.autosave(save(90_010));
    expect(tickAt(AUTO)).toBe(90_010);
  });
});
