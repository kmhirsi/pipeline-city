/* oxlint-disable import/max-dependencies -- the HUD puts every panel of the game on the screen */
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the HUD
import './ui.css';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { booted } from '../../app/boot';
import { arriving, leaving, played } from '../../app/store';
import { fmtTicks } from './logic';
import { Icon } from './kit/Icons';
import { StatusHud } from '../../features/board/ui/status/StatusHud';
import { SwapNote } from '../../features/board/ui/status/SwapNote';
import { ViewLadder } from '../../features/board/ui/ViewLadder';
import { PcWindows } from '../../features/board/ui/PcWindows';
import { InventoryBar, InventoryPanel } from '../../features/economy/ui/shop/Inventory';
import { LensBranch } from '../../features/economy/ui/shop/LensBranch';
import { PickerCard } from '../../features/economy/ui/shop/PickerCard';
import { Tooltip } from './kit/Hover';
import { Notice, Toasts } from './panels/Toasts';
import { watchPanelCues } from './panelCues';
import { NewGameScreen } from './panels/NewGame';
import { MenuLayer } from './panels/MenuLayer';
import * as pausedPanel from './panels/Paused';
import { LoadConfirm } from './panels/LoadConfirm';
import { Controls } from './panels/Controls';
import { SandboxBar } from '../../features/sandbox/ui/SandboxBar';
import { Laptop } from '../../features/business/ui/Laptop';
import { HeldNews } from '../../features/economy/ui/progress/HeldNews';
import { LevelBar, MilestoneScreen, NextLine } from '../../features/economy/ui/progress/Levels';
import { BuildMode, Gallery, Shop } from '../../features/economy/ui/shop/Shop';
import { TutorialLayer } from '../../features/tutorial/ui/TutorialLayer';
import { AlmanacPanel } from '../../features/jobs/ui/AlmanacPanel';
import { JobsWindow } from '@/features/jobs/ui/window/JobsWindow';
import { CrashPanel } from './panels/CrashPanel';
import { SettingsScreen } from './panels/Settings';
import { Cash, MachineStat, PowerStat, Reputation } from './HudChips';
import { PAUSED_FEATURES } from './hudFeatures';
import { InsetReporter } from './HudInsets';
import { PausedNote, SlowNote } from './HudNotes';
import { DockKeys, MenuKeys, PauseKey } from './HudKeys';
import { lit } from './hudLit';
import { SpeedControl } from './HudSpeed';
import { gameMenuOpen } from './state';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the game shell (after ui.css: they win its ties)
import './shell.css';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the Status overlay
import './status.css';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the Performance overlay (after status.css: it uses its boxes)
import './perf.css';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the Airflow overlay's boxes (after perf.css: it uses its tags and its card)
import './heat.css';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of what shows with several machines (after shell.css: it uses its windows)
import './fleet.css';
// oxlint-disable-next-line import/no-unassigned-import -- the main menu's screens on its wall (after shell.css: their windows are the game's)
import './wall.css';

type Snap = NonNullable<typeof played.value>;

/** The player leaves for the main menu: the HUD fades (menu.css), and a save that takes its time says so. */
function Leaving() {
  return (
    <p
      class="leaving"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
      aria-live="polite"
    >
      Saving…
    </p>
  );
}

// The parts below are plain functions, not components: the element tree stays flat, so what the two screens of `Hud` share keeps its state.

/** What opens over the main menu. Nothing while the page loads: a notice waits until it can be read. */
function menuScreens(ready: boolean) {
  if (!ready) {
    return null;
  }
  return (
    <>
      <NewGameScreen />
      <Gallery />
      <BuildMode />
      <SettingsScreen />
      <LoadConfirm />
      <div class="stack over-menu">
        <Notice />
      </div>
    </>
  );
}

const sep = () => <i class="hs-sep" aria-hidden="true" />;

/** The Stats tab (top left): what the player has and how the machine does. Four read-outs, each an icon, a label and a value. */
function statsTab(s: Snap) {
  return (
    <div class="hud-side hud-left k-plate">
      <Cash s={s} />
      {sep()}
      <Reputation s={s} />
      {sep()}
      <PowerStat s={s} />
      {sep()}
      <MachineStat s={s} />
    </div>
  );
}

/** The top centre tab: the level and its goal. A sandbox pins the rules level, so its tools stand there instead. */
function centreTab(s: Snap) {
  if (s.sandbox) {
    return (
      <div
        class="hud-side hud-center hud-sbx k-plate"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
        role="group"
        aria-label="Sandbox"
      >
        <SandboxBar s={s} />
      </div>
    );
  }
  return (
    <div class={`hud-side hud-center k-plate ${lit('level')}`} data-hud="level">
      <LevelBar s={s} />
    </div>
  );
}

/** The Clock tab (top right): the game time, pause, the speeds and the menu. */
function clockTab(s: Snap) {
  const menuOpen = gameMenuOpen.value;
  return (
    <div class="hud-side hud-right k-plate">
      <div class="hs hs-time" title="Game time">
        <Icon name="clock" size={17} class="hs-ico" />
        <span class="hs-col">
          <span class="hs-lab">Time</span>
          <span class="hs-val time">{fmtTicks(s.baseTick)}</span>
        </span>
      </div>
      {sep()}
      <SpeedControl />
      {sep()}
      <div class="menu">
        <button
          type="button"
          class={`k-ibtn ${menuOpen ? 'on' : ''}`}
          data-cue="silent"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Menu"
          title="Menu (Esc)"
          onClick={() => {
            gameMenuOpen.value = !menuOpen;
          }}
        >
          <Icon name="lines" size={17} />
        </button>
      </div>
    </div>
  );
}

function topBar(s: Snap) {
  return (
    <header class="hud">
      {statsTab(s)}
      {centreTab(s)}
      {clockTab(s)}
    </header>
  );
}

/** The lane under the top centre tab: the next step, then what the game tells the player (a pause, a part that waits, slow motion, a refused action, a hint), one under the other. */
function topLane() {
  return (
    <div class="hud-lane">
      <NextLine />
      <PausedNote />
      <SwapNote />
      <SlowNote />
      <Notice />
      <Toasts />
    </div>
  );
}

/** The bottom edge: the shelf of parts over the dock (centre), the View ladder (left) and the Overlay group (right). */
function bottomEdge(s: Snap) {
  return (
    <>
      <div class="stack">
        <InventoryPanel s={s} />
        <InventoryBar s={s} />
      </div>
      <ViewLadder />
      <LensBranch s={s} />
    </>
  );
}

/** What opens over the game and wants an answer or a look: it waits until the eye has come in from the menu. */
function overGame() {
  return arriving.value ? null : (
    <>
      <TutorialLayer />
      <HeldNews />
    </>
  );
}

export function Hud(): JSX.Element {
  const s = played.value;
  useEffect(() => watchPanelCues(), []);
  if (!s) {
    return (
      <>
        <MenuLayer />
        {menuScreens(booted.value)}
      </>
    );
  }
  return (
    <>
      <MenuLayer />
      <InsetReporter />
      <PauseKey />
      <MenuKeys />
      <DockKeys />
      {topBar(s)}
      {topLane()}
      <StatusHud s={s} />
      {overGame()}
      <pausedPanel.Paused features={PAUSED_FEATURES} />
      <PickerCard />
      <NewGameScreen />
      <MilestoneScreen s={s} />
      <Shop s={s} />
      <PcWindows />
      <SettingsScreen />
      <LoadConfirm />
      <Controls />
      {leaving.value && <Leaving />}
      <Laptop s={s} />
      <AlmanacPanel />
      <JobsWindow />
      <CrashPanel />
      <Tooltip />
      {bottomEdge(s)}
    </>
  );
}
