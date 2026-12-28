// The saves the browser keeps: the autosave, and the previous save that a new or a loaded game puts aside (`store.ts` re-exports the offers). A save that cannot be
// opened is never lost and never copied over a good one: it goes to a key of its own, and the menu gives it as a file. One tab writes at a time (`savesHere`).

import { signal } from '@preact/signals';
import { parseSave } from '../worker/game/save';
import type { SaveV1 } from '../worker/protocol';
import { played } from './gameSignals';
import { lastError, SAY } from './say';

/** The autosave as it stands: found on startup, and new with each save. The main menu offers it. */
export const autosaveOffer = signal<SaveV1 | null>(null);
/** When the autosave was written (ms since 1970), if it is known: the menu says how long ago ("Level 3 · 5 min ago"). */
export const autosaveAt = signal<number | null>(null);
/** The previous save: the autosave that another game took the place of. The menu offers it while it exists. */
export const previousOffer = signal<SaveV1 | null>(null);
/** When the previous save was written (ms since 1970), if it is known. */
export const previousAt = signal<number | null>(null);
/** The text of a save that this version cannot open. The menu gives it as a file. */
export const damagedSave = signal<string | null>(null);

const AUTOSAVE_KEY = 'pipeline-city.autosave';
const PREVIOUS_KEY = 'pipeline-city.previous';
/** The tab that writes the autosave. */
const TAB_KEY = 'pipeline-city.tab';
/** Beside a save's key: when it was written, and the text that could not be opened. */
const AT = '.at',
  DAMAGED = '.damaged';

/** A game under this many ticks (5 minutes at 1x) does not take the place of a longer previous save: a second New game must not cost the player the first one. */
const SHORT_TICKS = 1200;

const TELL = {
  damaged: `${SAY}Your last save cannot be opened: it is damaged, or from another version of the game. It is kept, and the menu gives it to you as a file. Your other saves are safe.`,
  full: `${SAY}Your browser could not keep the autosave: its storage is full or blocked. Export the game to a file from the menu, so that you do not lose it.`,
  otherTab: `${SAY}You play in another tab now, and that tab saves the game. This tab does not save any more. To play here, go to the main menu and press Continue.`,
};

interface Stored {
  save: SaveV1 | null;
  at: number | null;
}
const NONE: Stored = { save: null, at: null };

const opened = (raw: string): SaveV1 | null => {
  try {
    return parseSave(JSON.parse(raw));
  } catch {
    return null;
  }
};

/** A save was put aside just now. */
let putAside = false;

/** A save was put aside as the page loaded: the player hears it. */
export function tellDamaged(): void {
  if (putAside) {
    lastError.value = TELL.damaged;
  }
  putAside = false;
}

/** A save that was put aside, when this version can open it (the player came back to a newer game): it goes back to its place. */
function takeBack(key: string): SaveV1 | null {
  const raw = localStorage.getItem(key + DAMAGED) ?? '',
    save = raw === '' ? null : opened(raw);
  if (save) {
    localStorage.setItem(key, raw);
    localStorage.removeItem(key + DAMAGED);
  } else if (raw !== '') {
    damagedSave.value ??= raw;
  }
  return save;
}

/** The save under this key, if any and valid. One that cannot be opened is put aside. */
function stored(key: string): Stored {
  try {
    const raw = localStorage.getItem(key) ?? '',
      save = raw === '' ? takeBack(key) : opened(raw),
      at = Number(localStorage.getItem(key + AT));
    if (save) {
      return { save, at: Number.isFinite(at) && at > 0 ? at : null };
    }
    if (raw !== '') {
      damagedSave.value = raw;
      putAside = true;
      localStorage.setItem(key + DAMAGED, raw);
      localStorage.removeItem(key);
    }
    return NONE;
  } catch {
    return NONE; // (storage unavailable, or no room to put it aside: it stays where it is)
  }
}

/** Read the autosave, if any and valid, and offer it in the HUD. Returns whether one was found. */
export function loadAutosaveOffer(): boolean {
  const { save, at } = stored(AUTOSAVE_KEY);
  autosaveOffer.value = save;
  autosaveAt.value = at;
  return save !== null;
}

/** Read the previous save, if any and valid, and offer it in the menu. Returns whether one was found. */
export function loadPreviousOffer(): boolean {
  const { save, at } = stored(PREVIOUS_KEY);
  previousOffer.value = save;
  previousAt.value = at;
  return save !== null;
}

/** The player has the damaged save as a file: it goes from the menu. */
export function dropDamaged(): void {
  damagedSave.value = null;
  try {
    localStorage.removeItem(AUTOSAVE_KEY + DAMAGED);
    localStorage.removeItem(PREVIOUS_KEY + DAMAGED);
  } catch {
    /* storage unavailable: there is nothing to remove */
  }
}

/** This tab, and whether another one has taken over the saves since the game here started. */
const tab = Math.random().toString(36).slice(2);
let elsewhere = false;

/** The game that the player starts here is the one that is saved: any other tab stops writing. */
export function savesHere(): void {
  elsewhere = false;
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    /* storage unavailable: the next autosave says so */
  }
}

/** Another tab has written the autosave: the game that stands behind this menu is older. */
export const savedElsewhere = (): boolean => elsewhere;

/** Another tab saves the game that is played here. (A notice in a tab that nobody looks at would be over before the player comes back to it.) */
function tellOtherTab(): void {
  if (elsewhere && played.peek() && !document.hidden) {
    lastError.value = TELL.otherTab;
  }
}

/** Follows the other tabs of the game: the one where the player started last writes, and this one says that it does not. */
export function watchTabs(): void {
  document.addEventListener('visibilitychange', tellOtherTab);
  globalThis.window.addEventListener('storage', ({ key, newValue }) => {
    if (key === TAB_KEY && newValue !== null && newValue !== tab) {
      elsewhere = true;
      tellOtherTab();
    } else if (key === AUTOSAVE_KEY && !played.peek()) {
      elsewhere = true;
      loadAutosaveOffer();
    }
  });
}

/** The browser refused the last autosave: the player hears it once, not every 10 seconds. */
let refused = false;

/** Per-viewer convenience only: the real save is the exported file. The offer follows it: it is what the menu goes on with. */
export function autosave(save: SaveV1): void {
  if (elsewhere) {
    return;
  }
  autosaveOffer.value = save;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(save));
    const at = Date.now();
    localStorage.setItem(AUTOSAVE_KEY + AT, String(at));
    autosaveAt.value = at;
    refused = false;
  } catch {
    if (!refused) {
      lastError.value = TELL.full;
    }
    refused = true;
  }
}

/** Copy the autosave to the previous-save key, before another game takes its place. No autosave, or only a few minutes of play: the old previous save stays. */
export function keepAutosaveAsPrevious(): void {
  const { save, at } = stored(AUTOSAVE_KEY),
    { save: old } = stored(PREVIOUS_KEY);
  if (save && !(old && save.baseTick < SHORT_TICKS && save.baseTick < old.baseTick)) {
    try {
      localStorage.setItem(PREVIOUS_KEY, localStorage.getItem(AUTOSAVE_KEY) ?? '');
      localStorage.setItem(PREVIOUS_KEY + AT, at === null ? '' : String(at));
    } catch {
      /* storage unavailable: no previous save is kept */
    }
  }
  loadPreviousOffer();
}
