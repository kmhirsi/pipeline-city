/* oxlint-disable import/max-dependencies -- the HUD puts every panel of the game on the screen */
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the HUD
import './ui.css';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { booted } from '../../app/boot';
import { leaving, snapshot, starting, toggleZoomSlow, zoomSlowdown } from '../../app/store';
import { fmtTicks } from './logic';
import { Icon } from './kit/Icons';
import { StatusHud } from '../../features/board/ui/status/StatusHud';
import { ViewLadder } from '../../features/board/ui/ViewLadder';
import { MachineDrawer } from '../../features/board/ui/MachineDrawer';
import { InventoryBar, InventoryPanel } from '../../features/economy/ui/shop/Inventory';
import { LensBranch } from '../../features/economy/ui/shop/LensBranch';
import { PickerCard } from '../../features/economy/ui/shop/PickerCard';
import { OsModal } from '../../features/os/ui/OsPanel';
import { Tooltip } from './kit/Hover';
import { Notice, Toasts } from './panels/Toasts';
import { watchPanelCues } from './panelCues';
import { NewGameScreen } from './panels/NewGame';
import { MainMenu } from './panels/MainMenu';
import * as pausedPanel from './panels/Paused';
import { LoadConfirm } from './panels/LoadConfirm';
import { Controls } from './panels/Controls';
import { SandboxJobs } from '../../features/sandbox/ui/SandboxJobs';
import { SandboxTools } from '../../features/sandbox/ui/SandboxTools';
import { LevelBar, LevelUpModal, MilestoneScreen } from '../../features/economy/ui/progress/Levels';
import { BuildMode, Gallery, Shop } from '../../features/economy/ui/shop/Shop';
import { TutorialCard } from '../../features/tutorial/ui/TutorialCard';
import { AlmanacPanel } from '../../features/jobs/ui/AlmanacPanel';
import { LogPanel } from './panels/LogPanel';
import { CrashPanel } from './panels/CrashPanel';
import { SettingsScreen } from './panels/Settings';
import { Cash, MachineStat, PowerStat, Reputation } from './HudChips';
import { PAUSED_FEATURES } from './hudFeatures';
import { InsetReporter } from './HudInsets';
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

type Snap = NonNullable<typeof snapshot.value>;

/**
 * The game's name over the live board before a game, where the boot screen had it (index.html): it stays as that screen fades. It fades out
 * as the game starts, and stays in the page for that (the HUD keeps the same element).
 */
function Title({ on, quick = false }: { on: boolean; quick?: boolean }) {
  // `quick`: a studio screen covers the room, and the name must not show through it as it fades
  return (
    <div class={`title ${on ? '' : 'gone'} ${quick ? 'quick' : ''}`} aria-hidden={!on}>
      Pipeline City
    </div>
  );
}

/**
 * Zoomed in, the machine is shown in slow motion so a block can be followed: a note under the top centre tab says so, and its button turns
 * the slow motion off (Settings, Interface has the same switch).
 */
function SlowNote() {
  const slow = zoomSlowdown.value;
  return slow < 0.97 ? (
    <div
      class="slow-note k-toast"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="clock" size={15} />
      <b>Slow motion</b>
      <span>The chip runs at {Math.round(slow * 100)}% speed this close</span>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        title="Slow motion when zoomed in: on (click to turn off; Settings, Interface turns it back on)"
        onClick={toggleZoomSlow}
      >
        Turn off
      </button>
    </div>
  ) : null;
}

/** What "Starting…" says to do next: wait a few seconds, and reload when nothing comes (a worker that fails shows its own notice, `store.ts`). */
const STARTING_HINT = 'This takes a few seconds. If nothing happens, reload the page.';

/** A game is starting (the worker boots): this stands where the menu was, so the click is seen at once. The ring turns on the compositor, so it turns while the page works. */
function Starting({ text = 'Starting…', hint }: { text?: string; hint?: string }) {
  return (
    <div
      class="starting"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
      aria-live="polite"
    >
      <i class="starting-ring" aria-hidden="true" />
      <span class="starting-text">
        {text}
        {hint !== undefined && hint !== '' && <small class="starting-hint">{hint}</small>}
      </span>
    </div>
  );
}

// The parts below are plain functions, not components: the element tree stays flat, so what the two screens of `Hud` share keeps its state.

/** Before the first snapshot: the main menu (or the "Starting…" note) and what shows over it. */
function bootScreen(ready: boolean) {
  return (
    <>
      {starting.value ? (
        <Starting text={ready ? 'Starting…' : 'Getting the room ready…'} hint={STARTING_HINT} />
      ) : (
        <MainMenu ready={ready} />
      )}
      <NewGameScreen />
      {ready && (
        <>
          <Gallery />
          <BuildMode />
        </>
      )}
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
        <SandboxTools s={s} />
        <SandboxJobs s={s} />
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

/** The lane under the top centre tab: what the game tells the player (slow motion, a refused action, a hint), one under the other. */
function topLane() {
  return (
    <div class="hud-lane">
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

export function Hud(): JSX.Element {
  const s = snapshot.value;
  useEffect(() => watchPanelCues(), []);
  // (the menu shows over the boot screen while the world loads, app/boot.ts: what needs the 3D world waits for `booted`, and a game chosen
  // meanwhile starts when the screen goes, `startSim`)
  // (a game that is starting stands in place of the menu; the notice shows a refused file here as in a game)
  if (!s) {
    return bootScreen(booted.value);
  }
  return (
    <>
      <Title on={false} />
      <InsetReporter />
      <PauseKey />
      <MenuKeys />
      <DockKeys />
      {topBar(s)}
      {topLane()}
      <StatusHud s={s} />
      <TutorialCard />
      <pausedPanel.Paused features={PAUSED_FEATURES} />
      <PickerCard />
      <NewGameScreen />
      <MilestoneScreen s={s} />
      <Shop s={s} />
      <MachineDrawer />
      <SettingsScreen />
      <LoadConfirm />
      <Controls />
      {leaving.value && <Starting text="Saving…" />}
      <OsModal />
      <AlmanacPanel />
      <LogPanel />
      <CrashPanel />
      <Tooltip />
      <LevelUpModal />
      {bottomEdge(s)}
    </>
  );
}
