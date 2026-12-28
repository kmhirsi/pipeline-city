/* oxlint-disable import/max-dependencies -- the way in and out of a game joins the signals, the worker, the saves and the world's hooks */
// The saved game behind the main menu (docs/render/load.md "The menu is the room"). It starts with the page, in its worker, while the page still loads the
// 3D code: the room behind the menu is the player's own, its PC boots, and then its clock stands still. Continue lets the clock go and the camera fly in:
// nothing loads. The way back is the same in reverse: the game is saved, its clock holds, and the menu comes over the room as it stands.
import { batch } from '@preact/signals';
import type { SaveV1, Snapshot } from '../../worker/protocol';
import { booted } from '../boot';
import { newRoomAside, titleFirst, titleWakes } from '../firstSnapshot';
import { behindMenu, crash, DEFAULT_SPEED, leaving, played, snapshot, speed, starting } from '../gameSignals';
import { focusMachine, inView, machinesView, NO_MACHINES, opensAt } from '../machinesView';
import { autosave, autosaveOffer, loadAutosaveOffer, savedElsewhere } from '../savedGames';
import { link, send } from '../simLink';
import {
  comeIn,
  holdBehindMenu,
  onceBooted,
  playOn,
  requestSave,
  startBehindMenu,
  startSim,
  stopWorker,
} from '../simRun';
import { stillAsked } from './stillTool';

/** The sim's speed while the PC boots behind the menu, and how long that may take (ms). */
const BOOT_SPEED = 16,
  BOOT_MS = 6000;
/** How long the first room waits for the saved game (ms): after it, the title's own room is built. */
const WAIT_MS = 5000;
/** A sim that does not answer a save request in this long (ms) does not keep the player in the game. */
const LEAVE_WAIT_MS = 1500;
/** The HUD's fade as the player leaves (ms, menu.css). */
const HUD_FADE_MS = 300;

/** The lights are on and the screen shows its mark: the PC waits there, and boots on as the player comes in. */
const UP: ReadonlySet<string> = new Set(['posting', 'mounting', 'booting-os', 'idle-os', 'running-os']);

/** Continue was pressed before the saved game stood. */
let wanted = false;

/** The New game screen is open. */
let choosing = false;

/** Calls `then` with the snapshots, until it says that it is done. */
function follow(then: (s: NonNullable<typeof snapshot.value>) => boolean): void {
  let done = false;
  const off = snapshot.subscribe((s) => {
    if (!done && s && then(s)) {
      done = true;
      queueMicrotask(() => {
        off();
      });
    }
  });
}

/**
 * Boots the PC on the desk as the player would, and the other machines, then holds the clock. A PC that has never run stays as it is: its first start is the player's. The save
 * can show a server: the button is the PC's all the same (a message without a machine is for it).
 */
function bootPc(save: SaveV1): void {
  if (!save.progress.poweredOn || stillAsked()?.dark === true) {
    return;
  }
  send({ type: 'powerButton' });
  if (save.fleet) {
    // (a loaded machine is off: the others start with it, as many as can and as the breakers hold, or the player would come back to a dark room)
    send({ type: 'powerAll', on: true });
  }
  if (!behindMenu.peek()) {
    return; // the player is in the game already: its clock is the player's
  }
  send({ type: 'setSpeed', speed: BOOT_SPEED });
  titleWakes.value = true;
  const from = performance.now();
  follow((s) => {
    if (!behindMenu.peek()) {
      titleWakes.value = false;
      return true;
    }
    const { phase } = machinesView.peek().machines.find((m) => m.id === NO_MACHINES.inView) ?? s;
    if (!UP.has(phase) && performance.now() - from < BOOT_MS) {
      return false;
    }
    send({ type: 'setSpeed', speed: 0 });
    titleWakes.value = false;
    return true;
  });
}

/** The menu goes, and the clock runs: the room, the machine and the game stand already. */
function goOn(): void {
  wanted = false;
  batch(() => {
    comeIn();
    behindMenu.value = false;
    starting.value = false;
  });
  playOn();
}

/** The saved game shows: its PC boots. */
function stands(save: SaveV1): void {
  if (wanted) {
    goOn();
  } else if (choosing) {
    newRoomAside(true); // (the New game screen opened while the PC was built)
  }
  bootPc(save);
}

/** Starts the saved game behind the menu, when there is one. */
export function startTitle(): void {
  wanted = false;
  const save = autosaveOffer.peek();
  if (!save) {
    return;
  }
  startBehindMenu(save);
  const { worker } = link;
  follow(() => {
    if (worker === link.worker && behindMenu.peek()) {
      queueMicrotask(() => {
        stands(save);
      });
    }
    return true;
  });
}

/**
 * The same as the page loads. It resolves with the game's first snapshot, for the room and the PC that the page builds first (null: no save, or it
 * does not come). The game shows once they stand (`showTitle`).
 */
export async function loadTitle(): Promise<Snapshot | null> {
  startTitle();
  return behindMenu.peek()
    ? new Promise((resolve) => {
        setTimeout(() => {
          resolve(null);
        }, WAIT_MS);
        titleFirst(resolve);
      })
    : null;
}

/** Continue. */
export function continueGame(save: SaveV1): void {
  onceBooted(() => {
    if (savedElsewhere()) {
      // (the player went on in another tab: that game goes on here, not the older one behind the menu)
      loadAutosaveOffer();
      startSim(autosaveOffer.peek() ?? save);
    } else if (!behindMenu.peek() || crash.peek()) {
      startSim(save);
    } else if (snapshot.peek()) {
      goOn();
    } else {
      wanted = true;
      starting.value = true;
    }
  });
}

/** The New game screen opens or closes: the room of a new game is made ready beside the saved game's, so Start has little left to build. */
export function newGameScreen(open: boolean): void {
  if (open === choosing) {
    return;
  }
  choosing = open;
  // (Start closes the screen too: the game that comes takes the room)
  if (open ? played.peek() === null && booted.peek() : !starting.peek()) {
    newRoomAside(open);
  }
}

/** The game stops, and the saved one takes its place behind the menu. */
function startOver(): void {
  batch(() => {
    stopWorker();
    loadAutosaveOffer();
    leaving.value = false;
    startTitle();
  });
}

/** The game stands behind the menu from now on. */
function toMenu(): void {
  batch(() => {
    holdBehindMenu();
    speed.value = DEFAULT_SPEED;
    leaving.value = false;
  });
}

/**
 * Leaves the game that runs for the main menu (no page reload, nothing built): it is saved, and stands behind the menu from then on, its clock held. A
 * game that has crashed, or that does not answer within `LEAVE_WAIT_MS`, is left with the save it had.
 */
export function leaveSim(): void {
  if (!link.worker || !snapshot.peek() || crash.peek()) {
    startOver();
    return;
  }
  leaving.value = true;
  const from = performance.now();
  let left = false;
  const late = setTimeout(() => {
    left = true;
    startOver();
  }, LEAVE_WAIT_MS);
  requestSave((save) => {
    if (left) {
      return;
    }
    clearTimeout(late);
    autosave(save);
    // (the HUD has faded first: the camera moves then)
    setTimeout(toMenu, Math.max(0, HUD_FADE_MS - (performance.now() - from)));
  });
  // (the menu's picture is the desk's. The save, asked for first, keeps the machine in view, and Continue goes back to it)
  const was = inView.peek(),
    desk = NO_MACHINES.inView;
  opensAt.value = was === desk ? null : was;
  if (was !== desk) {
    focusMachine(desk);
  }
}
