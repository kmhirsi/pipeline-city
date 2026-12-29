// The page's store: the signals of the game that runs, and what the player does with a game as a whole (start, save, leave, speed, files). The parts are
// in modules of their own: the signals (`gameSignals.ts`), the worker (`simRun.ts`), the commands (`commands.ts`), the saves (`savedGames.ts`).
import type { SaveV1, Speed } from '../worker/protocol';
import { lastRunSpeed, saving, speed } from './gameSignals';
import { link, send } from './simLink';
import { autosave, keepAutosaveAsPrevious, savesHere } from './savedGames';
import { downloadSave, readSaveFile } from './saveFiles';
import { lastError, SAY } from './say';
import { requestSave, startSim } from './simRun';
import type * as simRunTypes from './simRun';

export {
  arriving,
  behindMenu,
  crash,
  DEFAULT_SPEED,
  lastRunSpeed,
  leaving,
  played,
  saving,
  snapshot,
  speed,
  starting,
} from './gameSignals';
export { continueGame, leaveSim } from './menu/titleGame';
export { saveHooks, saveWhenHidden, startSim } from './simRun';
export { online, setOnline, watchConnection } from './online';
export {
  autosaveAt,
  autosaveOffer,
  damagedSave,
  loadAutosaveOffer,
  loadPreviousOffer,
  previousAt,
  previousOffer,
  tellDamaged,
  watchTabs,
} from './savedGames';
export { exportCrash, exportCrashSave, exportDamaged, readSaveFile } from './saveFiles';
export { lastError } from './say';
export { toggleZoomSlow, zoomSlowdown, zoomSlowOn } from './zoomSlow';
export {
  acceptContract,
  acceptOrder,
  cancelMove,
  cancelSwap,
  clearQueue,
  connectCable,
  declineJob,
  declineKey,
  disconnectCable,
  ejectKey,
  formatDrive,
  fitParts,
  hurrySwap,
  ignoreContract,
  install,
  moveContract,
  plugKey,
  powerButton,
  powerCycle,
  promote,
  purchase,
  repairAll,
  sell,
  setAcceptRule,
  setCpuClock,
  setDataReserve,
  setJobClasses,
  setJobKinds,
  setLevel,
  setPrice,
  setRamClock,
  setReputation,
  setSpoolAlloc,
  setSpoolDrive,
  setSpoolSlots,
  spawnKey,
  stepCycles,
  stepGpu,
  stepTick,
  stopOrder,
  stopPromotion,
  undoDeal,
  uninstall,
  uninstallOs,
  viewCore,
} from './commands';

/** Save the game now, as the autosave does every 10 s (the menu's "Save now"); `done` runs once it is written. */
export function saveNow(done?: () => void): void {
  saving.value = true;
  savesHere();
  requestSave((save) => {
    autosave(save);
    saving.value = false;
    done?.();
  });
}

/** New game: the autosave is kept as the previous save first, then a new game starts (`startSim`). */
export function startNewGame(opts: simRunTypes.NewGameOpts = {}): void {
  keepAutosaveAsPrevious();
  startSim(null, opts);
}

/** Another saved game takes the place of the one in the autosave, which becomes the previous save. The new one is written at once: it is never only in memory. */
export function loadGame(save: SaveV1): void {
  keepAutosaveAsPrevious();
  savesHere();
  autosave(save);
  startSim(save);
}

export function setSpeed(s: Speed): void {
  speed.value = s;
  if (s !== 0) {
    lastRunSpeed.value = s;
  }
  send({ type: 'setSpeed', speed: s });
}

/** Space: pause, and resume at the speed the game was running at (the default for a new game). */
export function togglePause(): void {
  if (speed.value === 0) {
    setSpeed(lastRunSpeed.value);
  } else {
    setSpeed(0);
  }
}

/** Download the current game as pipeline-city-<tick>.json. */
export function exportSave(): void {
  if (!link.worker) {
    lastError.value = `${
      SAY
    }The game is not running, so it cannot be saved to a file. Your save is unchanged. Start a game, then try again.`;
    return;
  }
  requestSave(downloadSave);
}

/** Read a save file, validate it, and restart the sim from it. Errors go to `lastError`. */
export async function importSave(file: File): Promise<void> {
  const save = await readSaveFile(file);
  if (save) {
    startSim(save);
  }
}
