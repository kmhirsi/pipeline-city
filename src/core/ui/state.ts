// UI-only signals: the stats panel, hint toasts, the guided tutorial's per-viewer state.
// Everything persisted is per-viewer (localStorage) and wrapped in try/catch. The tutorial's progress itself comes
// from the snapshot's `progress` flags; skip/finish/replay/acks live in `tutorialState.ts` and are also written into every
// save (`saveHooks`), so loading a save restores them. localStorage is the copy for the running game.
// One module per topic holds the signals. Import them from here: this module loads them all, so every effect runs, in
// the order of these lines.

export { clampScale, setUiScale, UI_SCALE_MAX, UI_SCALE_MIN, uiScale } from './uiScale';
export {
  billOpen,
  buildOpen,
  closeMilestones,
  closeOs,
  closeSettings,
  closeShop,
  controlsOpen,
  copyOpen,
  newPcOpen,
  fitTarget,
  galleryOpen,
  gameMenuOpen,
  inventoryKind,
  inventoryOpen,
  machineTab,
  milestones,
  netOpen,
  openMachine,
  openMilestones,
  openSettings,
  openShop,
  openShopAt,
  laptopOpen,
  osOpen,
  portsOpen,
  roomPowerOpen,
  roomTrouble,
  sellOpen,
  settingsFrom,
  settingsOpen,
  shopFocus,
  shopOpen,
  statsOpen,
  toggleBill,
  toggleInventory,
  toggleMachine,
  toggleNet,
  toggleOs,
  toggleShop,
  toggleStats,
  toggleTrace,
} from './panelState';
export type { MachineTab } from './panelState';
export {
  ackStep,
  declineOsLesson,
  finishTutorial,
  replayTutorial,
  resetTutorial,
  skipTutorial,
  startTutorial,
  takeOsLesson,
  tutorial,
} from './tutorialState';
export { dismissToast, hintRoute, nextSpeaks, resetHints, tellTrouble, toasts, toastsWait } from './toastState';
export {
  clearHolds,
  closeControls,
  controlsFromMenu,
  holdActive,
  holdTop,
  menuFamily,
  menuReturnFocus,
  openControlsFromMenu,
  pauseForTutorialPopup,
  runAt,
  setHold,
  type Hold,
} from './holdState';
export { dismissLevelUp, levelUp } from './levelUpState';
export { history, type Sample } from './activity';
