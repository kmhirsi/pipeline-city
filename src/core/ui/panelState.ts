// Which panel, drawer or screen is open, and the inventory shelf's filter. `state.ts` re-exports it.

import { batch, computed, effect, signal } from '@preact/signals';
import { selected } from '../../app/hover';
import { traceOpen } from '../../app/scrub';
import { snapshot, speed } from '../../app/store';
import * as logic from './logic';
import * as settingsnav from './panels/settingsnav';

// ---- stats drawer (part upgrades live in the contextual picker) ----

// Paused (speed 0): UI animations that show sim activity stop too. CSS keys on `.paused` at the root (see `.sim-anim`).
// Purely interactive feedback (hover, panels, toasts) is not frozen.
effect(() => {
  if (typeof document !== 'undefined') {
    document.documentElement?.classList.toggle('paused', speed.value === 0);
  }
});

export const statsOpen = signal(false);
/** Whether the power bill card is open. Shared so the phone menu can open it (PowerBill.tsx draws it). */
export const billOpen = signal(false);
export const netOpen = signal(false);
/** The OS window (a modal like the almanac and the log): the resource monitor, the spool settings and (work in progress) apps. Opened from the bottom bar, the HUD chip and the menu. */
export const osOpen = signal(false);
export const toggleOs = (): void => {
  osOpen.value = !osOpen.value;
};
export const closeOs = (): void => {
  osOpen.value = false;
};
/** The laptop on the desk (features/business): the accounts, marketing and the market. It opens with `openLaptop` (features/business/ui/laptopState.ts). */
export const laptopOpen = signal(false);
/** The router's port table (`features/network/ui/PortTable.tsx`). */
export const portsOpen = signal(false);
/** What one more machine like the one in view takes and costs (`features/economy/ui/copy/CopyWindow.tsx`). */
export const copyOpen = signal(false);
/** How to sell a whole PC, a server or a rack (`features/economy/ui/whole/SellWindow.tsx`; `sellState.ts` has which). */
export const sellOpen = signal(false);
/** The room's power and air (`features/site/ui/RoomPower.tsx`): the breaker panel opens it too. */
export const roomPowerOpen = signal(false);
/** What is wrong with the room's power now, in a word and a line, or null (`features/site/ui/roomAlerts.ts` writes it). */
export const roomTrouble = signal<{ tone: 'ok' | 'warn' | 'bad'; word: string; say: string } | null>(null);
/** The in-game menu (the "…" button in the bar). Esc opens it when nothing else is open (`Hud.tsx`). */
export const gameMenuOpen = signal(false);
/** The controls reference: every key and mouse move of the game (`panels/Controls.tsx`; the menu's Help, and the ? key). */
export const controlsOpen = signal(false);
/** The Settings screen (SPEC §5.6, `panels/Settings.tsx`): the picture and the interface, over the menu, the game or a studio screen. Its opener lives in `panels/settingsnav.ts`. */
export const settingsOpen = computed(() => settingsnav.settingsOpener.value !== null);
export const settingsFrom = computed<settingsnav.SettingsFrom>(() => settingsnav.settingsOpener.value ?? 'menu');
export const openSettings = (from: settingsnav.SettingsFrom = 'menu'): void => {
  settingsnav.openSettings(from);
};
/** Back and Esc: closes Settings and returns to its opener. The game menu shows again when it opened Settings (SPEC §9). */
export const closeSettings = (): void => {
  batch(() => {
    if (settingsnav.closeSettings() === 'paused') {
      gameMenuOpen.value = true;
    }
  });
};
// ---- the Machine drawer (the right edge): the stats, the power bill, the network and the trace are its tabs, one at a time ----

/** The Parts tab: each part of the machine, and what fits in its place. */
const partsOpen = signal(false);
export type MachineTab = 'overview' | 'parts' | 'power' | 'network' | 'trace';
/** The tab the Machine drawer shows; null while it is closed. Each tab keeps its own open flag (the menu, the keys and the tutorial set them). */
export const machineTab = computed<MachineTab | null>(() => {
  if (statsOpen.value) {
    return 'overview';
  }
  if (partsOpen.value) {
    return 'parts';
  }
  if (billOpen.value) {
    return 'power';
  }
  if (netOpen.value) {
    return 'network';
  }
  return traceOpen.value ? 'trace' : null;
});
/** Opens the Machine drawer on `tab` (null: closes it). The other tabs close: the drawer holds one. */
export const openMachine = (tab: MachineTab | null): void => {
  batch(() => {
    statsOpen.value = tab === 'overview';
    partsOpen.value = tab === 'parts';
    billOpen.value = tab === 'power';
    netOpen.value = tab === 'network';
    traceOpen.value = tab === 'trace';
  });
};
const toggleTab = (tab: MachineTab) => (): void => {
  openMachine(machineTab.value === tab ? null : tab);
};
/** The dock's Machine button: opens the drawer on its overview, or closes it. */
export const toggleMachine = (): void => {
  openMachine(machineTab.value === null ? 'overview' : null);
};
export const toggleStats = toggleTab('overview');
/** The network tab (it has something to show once a router exists). */
export const toggleNet = toggleTab('network');
export const toggleBill = toggleTab('power');
export const toggleTrace = toggleTab('trace');

// ---- milestone screen (the ladder of levels; opened from the HUD level bar, the menu and a locked tile) ----

/** Open flag and the level to scroll to (null: the current level). */
/** The shop: every item in the game, with its price and state. */
export const shopOpen = signal(false);
export const openShop = (): void => {
  shopOpen.value = true;
};
/** The part the shop should show when it opens (the picker's 3D view button); the shop clears it once it has. */
export const shopFocus = signal<string | null>(null);
export const openShopAt = (specId: string): void => {
  shopFocus.value = specId;
  shopOpen.value = true;
};
export const closeShop = (): void => {
  shopOpen.value = false;
};
export const toggleShop = (): void => {
  shopOpen.value = !shopOpen.value;
};

/** The gallery (main menu): every part as a 3D model. */
export const galleryOpen = signal(false);

/** Build my PC (main menu): the machine alone on a stage, to build it and swap its parts (features/board/ui/BuildMode.tsx). */
export const buildOpen = signal(false);

export const milestones = signal<{ focus: number | null } | null>(null);
export const openMilestones = (focus: number | null = null): void => {
  milestones.value = { focus };
};
export const closeMilestones = (): void => {
  milestones.value = null;
};

// ---- inventory tray (spare parts; drag them from here onto the board) ----

export const inventoryOpen = signal(false);
export const toggleInventory = (): void => {
  inventoryOpen.value = !inventoryOpen.value;
};
/** Shelf filter by kind (null = all). */
export const inventoryKind = signal<string | null>(null);
/**
 * The world id whose fitting parts the shelf is showing (set by selecting something on the PC, kept while a tile is picked,
 * cleared by "Show all" or by selecting something that has no fitting parts to offer).
 */
export const fitTarget = signal<string | null>(null);

effect(() => {
  const sel = selected.value;
  if (sel === null || sel === '' || sel.startsWith('inv:')) {
    if (sel === null || sel === '') {
      fitTarget.value = null;
    }
    return;
  }
  const s = snapshot.peek();
  const f = logic.fitFilterFor(sel, s);
  const any = f !== null && s !== null && s.inventory.some((it) => logic.fitsFilter(f, it));
  fitTarget.value = any ? sel : null;
  if (any) {
    inventoryOpen.value = true;
    inventoryKind.value = null;
  }
});
