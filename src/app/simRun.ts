// The sim's worker: it starts with a save or a new game, its messages become the page's signals, and it stops. `store.ts` exports what the page uses.
import { batch } from '@preact/signals';
import type { FromSim, SaveV1 } from '../worker/protocol';
import { booted } from './boot';
import { dropFirst, showWhenBuilt, worldHooks } from './firstSnapshot';
import { arriving, behindMenu, crash, DEFAULT_SPEED, played, snapshot, speed, starting } from './gameSignals';
import { atFirst, machinesView, NO_MACHINES, openView } from './machinesView';
import { lastError, SAY } from './say';
import { autosave, savesHere } from './savedGames';
import { link, send } from './simLink';
import { ViewReader } from './viewReader';

const AUTOSAVE_EVERY_MS = 10_000;

/** UI hooks, set by `ui/state.ts`: add per-viewer state (the tutorial's) to every save, and take it back from a loaded one. */
export const saveHooks = {
  attach: (s: SaveV1): SaveV1 => s,
  restore: (_s: SaveV1): void => {
    // Nothing until the UI sets it.
  },
};

let autosaveTimer: ReturnType<typeof setInterval> | undefined;
let saveWaiters: ((s: SaveV1) => void)[] = [];

/** Stops the worker and its autosave: no game runs (the snapshot is null, as before the first game). */
export function stopWorker(): void {
  link.worker?.terminate();
  link.worker = null;
  dropFirst();
  clearInterval(autosaveTimer);
  saveWaiters = [];
  batch(() => {
    snapshot.value = null;
    machinesView.value = NO_MACHINES;
    crash.value = null;
    starting.value = false;
    arriving.value = null;
    behindMenu.value = false;
    speed.value = DEFAULT_SPEED;
  });
}

/** The player comes into the game, from the menu or by a save: the eye goes to where the game opens. */
export function comeIn(): void {
  arriving.value = worldHooks.prepare ? 'far' : null;
  openView();
}

function showSnapshot(m: Extract<FromSim, { type: 'snapshot' }>): void {
  batch(() => {
    if (!snapshot.peek() && !behindMenu.peek()) {
      comeIn();
    }
    const { inView, machines } = machinesView.peek();
    if (inView !== m.machine || machines !== m.machines) {
      machinesView.value = { inView: m.machine, machines: m.machines };
    }
    snapshot.value = m.snapshot;
    // (the saved game behind the menu is not the one the player waits for)
    if (!behindMenu.peek()) {
      starting.value = false;
    }
  });
}

/** A message of the running sim, whose views `reader` puts together. */
function takeSimMessage(message: FromSim, reader: ViewReader) {
  const m = message.type === 'view' ? reader.read(message) : message;
  if (m.type === 'snapshot') {
    showWhenBuilt(m, snapshot.peek() === null, showSnapshot);
  } else if (m.type === 'error') {
    lastError.value = m.message;
    if (!snapshot.peek()) {
      starting.value = false;
    }
  } else if (m.type === 'crash') {
    crash.value = m.report;
    speed.value = 0; // the sim paused itself
  } else if (m.type === 'saved') {
    const waiters = saveWaiters;
    saveWaiters = [];
    const save = saveHooks.attach(m.save);
    for (const f of waiters) {
      f(save);
    }
  }
}

/** A new sim worker, wired to the store. A worker that has been replaced is not heard. */
function newSimWorker(): Worker {
  const w = new Worker(new URL('../worker/worker.ts', import.meta.url), { type: 'module' }),
    reader = new ViewReader();
  // oxlint-disable-next-line unicorn/prefer-add-event-listener -- one handler per worker; the tests' fake worker is driven through `onerror`
  w.onerror = () => {
    if (w !== link.worker) {
      return;
    }
    lastError.value = `${SAY}The game could not start. Your saves are safe. Try again, or use another browser.`;
    starting.value = false;
  };
  // oxlint-disable-next-line unicorn/prefer-add-event-listener -- one handler per worker; the tests' fake worker is driven through `onmessage`
  w.onmessage = (e: MessageEvent<FromSim>) => {
    if (w === link.worker) {
      takeSimMessage(e.data, reader);
    }
  };
  return w;
}

/** What a new game starts with. */
export interface NewGameOpts {
  sandbox?: boolean;
  preassembled?: boolean;
  maxed?: boolean;
}

/** Ends the running game and starts the worker with a save, or a new random game. */
function restart(save: SaveV1 | null, opts: NewGameOpts): void {
  if (save) {
    saveHooks.restore(save);
  }
  stopWorker();
  lastError.value = null;
  link.worker = newSimWorker();
  send({
    type: 'init',
    save: atFirst(save),
    seed: (Math.random() * 0x1_00_00_00_00) >>> 0,
    sandbox: Boolean(opts.sandbox),
    preassembled: Boolean(opts.preassembled),
    maxed: Boolean(opts.maxed),
  });
}

/** The clock runs, and the game is saved by itself. */
export function playOn(): void {
  savesHere();
  send({ type: 'setSpeed', speed: DEFAULT_SPEED });
  autosaveTimer = setInterval(() => {
    requestSave(autosave);
  }, AUTOSAVE_EVERY_MS);
}

/** The game goes behind the menu: its clock and its autosave hold. (`speed` stays: the fans turn on.) */
export function holdBehindMenu(): void {
  clearInterval(autosaveTimer);
  send({ type: 'setSpeed', speed: 0 });
  behindMenu.value = true;
}

/** Ends the wait of a game chosen before the world has loaded. */
let waitForBoot: (() => void) | null = null;

/**
 * The menu shows while the world loads. What was chosen there waits for the world: it goes at once after, and the menu says so (`starting`). A later
 * choice takes the place of an earlier one that still waits.
 */
export function onceBooted(go: () => void): void {
  if (booted.peek()) {
    go();
    return;
  }
  starting.value = true;
  waitForBoot?.();
  waitForBoot = booted.subscribe((b) => {
    if (b) {
      waitForBoot?.();
      waitForBoot = null;
      go();
    }
  });
}

/** (Re)start the worker with a save, or a new random game, for the player. */
export function startSim(save: SaveV1 | null, opts: NewGameOpts = {}): void {
  onceBooted(() => {
    // (in one batch: the 3D world hears that a game comes next, and does not build the title's room for it: `gamewait.ts`)
    batch(() => {
      restart(save, opts);
      starting.value = true;
    });
    playOn();
  });
}

/** Starts a saved game behind the menu, with its clock held (`menu/titleGame.ts`). */
export function startBehindMenu(save: SaveV1): void {
  batch(() => {
    restart(save, {});
    holdBehindMenu();
  });
}

export function requestSave(then: (s: SaveV1) => void): void {
  saveWaiters.push(then);
  send({ type: 'requestSave' });
}

/** The player goes to another tab or program, or closes the page: the game is saved at once. (A page that is gone before the sim answers loses 10 s at the most.) */
export function saveWhenHidden(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && played.peek() && !crash.peek()) {
      requestSave(autosave);
    }
  });
}
