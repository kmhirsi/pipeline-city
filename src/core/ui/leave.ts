// Leaving a game for the main menu (the in-game menu's "Main menu"). The game is saved and stands on behind the menu (`leaveSim`), and what belonged to its HUD shuts:
// a shop or a card left open must not open again over the next game, and the stats start from nothing. The 3D world stays as it is, so this is no reload.
import { highlight } from '../../app/interaction';
import { airflowLens, networkLens, performanceLens, powerLens, selected } from '../../app/hover';
import { leaveSim } from '../../app/store';
import { almanacOpen } from '../../features/jobs/ui/almanacState';
import { logOpen } from './panels/logState';
import {
  clearHolds,
  controlsOpen,
  copyOpen,
  gameMenuOpen,
  history,
  laptopOpen,
  milestones,
  newPcOpen,
  openMachine,
  osOpen,
  portsOpen,
  roomPowerOpen,
  sellOpen,
  shopOpen,
} from './state';
import { settingsOpener } from './panels/settingsnav';

export function leaveGame(): void {
  clearHolds(); // first: closing the menu below must not resume a game being left
  settingsOpener.value = null; // Settings is a computed view of its opener
  openMachine(null);
  for (const open of [
    osOpen,
    laptopOpen,
    portsOpen,
    copyOpen,
    newPcOpen,
    sellOpen,
    roomPowerOpen,
    shopOpen,
    controlsOpen,
    gameMenuOpen,
    almanacOpen,
    logOpen,
  ]) {
    open.value = false;
  }
  // (the room stands on behind the menu: no lens on it)
  for (const lens of [powerLens, networkLens, airflowLens, performanceLens]) {
    lens.value = false;
  }
  milestones.value = null;
  selected.value = null;
  highlight.value = [];
  history.value = [];
  leaveSim();
}
