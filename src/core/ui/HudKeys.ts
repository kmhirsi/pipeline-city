// The HUD's keys: Space (pause), Esc (menu), ? (controls), 1 to 6 (the dock), M and T (another machine). The components show nothing.

import { useEffect } from 'preact/hooks';
import { selected } from '../../app/hover';
import { dragging } from '../../app/interaction';
import { nextMachine } from '../../app/machinesView';
import { togglePause } from '../../app/store';
import { closeControls, controlsOpen, gameMenuOpen, holdActive } from './state';

/** The key went to a field that takes text (or a value): the HUD leaves it there. */
function typing(e: KeyboardEvent): boolean {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a key's target is an element, or nothing
  const t = e.target as HTMLElement | null;
  return Boolean(t && (t.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/u.test(t.tagName)));
}

/** Space pauses and resumes. It leaves text fields and sliders alone, and an open dialog keeps Space for its own buttons. */
export function PauseKey(): null {
  useEffect(() => {
    const mine = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) {
        return false;
      }
      if (typing(e)) {
        return false;
      }
      return !document.querySelector('.modal-back, .held, .pl-menu.newgame, .pl-menu.paused, .pl-menu.settings');
    };
    const down = (e: KeyboardEvent) => {
      if (!mine(e)) {
        return;
      }
      e.preventDefault();
      if (e.repeat) {
        return;
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the focused element of an HTML page
      (document.activeElement as HTMLElement | null)?.blur?.(); // a focused button would also take the Space as a press
      if (!holdActive.peek()) {
        togglePause();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (mine(e)) {
        e.preventDefault();
      }
    };
    globalThis.window.addEventListener('keydown', down);
    globalThis.window.addEventListener('keyup', up);
    return () => {
      globalThis.window.removeEventListener('keydown', down);
      globalThis.window.removeEventListener('keyup', up);
    };
  }, []);
  // (the player's own pause shows in the lane under the level: Hud.tsx `PausedNote`)
  return null;
}

/**
 * Esc opens the menu when nothing else is open to take it: an open dialog, a picked part's card or a drag keeps Esc for itself. The menu is the game's
 * pause screen, with the way back to the main menu. ? shows the controls.
 */
export function MenuKeys(): null {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) {
        return;
      }
      if (typing(e)) {
        return;
      }
      // (the Machine drawer takes Esc for itself: it closes first)
      const taken =
        document.querySelector('[role="dialog"], [role="alertdialog"], .pl-menu.paused, .k-drawer') !== null;
      if (e.key === '?') {
        if (taken && !controlsOpen.peek()) {
          return;
        }
        e.preventDefault();
        if (controlsOpen.peek()) {
          closeControls();
        } else {
          controlsOpen.value = true;
        }
      } else if (e.key === 'Escape' && !taken && (selected.peek() ?? '') === '' && !dragging.peek()) {
        gameMenuOpen.value = true;
      }
    };
    globalThis.window.addEventListener('keydown', down);
    return () => {
      globalThis.window.removeEventListener('keydown', down);
    };
  }, []);
  return null;
}

/**
 * A screen that covers the game (a dialog, the menu, Settings, a message that holds the clock): the dock's keys wait. A window of the dock
 * (`.k-win-back`) does not count: a digit switches it. The tutorial's welcome does not count either: it asks for the Parts key.
 */
const COVERED =
  '.modal-back:not(.k-win-back), .held:not([data-at="dock"]), .pl-menu.newgame, .pl-menu.paused, .pl-menu.settings, [role="alertdialog"]';

/** The keys that go to another machine. */
const MACHINE_KEYS: Partial<Record<string, (e: KeyboardEvent) => void>> = {
  m: (e) => {
    nextMachine(e.shiftKey ? -1 : 1);
  },
  // (as the digits do for the dock: it presses the button of the fleet strip)
  t: () => {
    document.querySelector<HTMLElement>('.fl-go')?.click();
  },
};

/**
 * The digits 1 to 6 press the dock's buttons (Parts, Shop, Jobs, Machine, Almanac, Laptop): each button carries its digit in `data-key`. M shows the next
 * machine, Shift+M the one before, and T the one that needs the player; they wait while the player holds a part.
 */
export function DockKeys(): null {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || typing(e)) {
        return;
      }
      if (!/^[1-6MmTt]$/u.test(e.key) || document.querySelector(COVERED) !== null) {
        return;
      }
      const machineKey = MACHINE_KEYS[e.key.toLowerCase()];
      if (machineKey) {
        if (!dragging.peek()) {
          machineKey(e);
        }
        return;
      }
      const button = document.querySelector<HTMLElement>(`.dockbar [data-key="${e.key}"]`);
      if (button && button.offsetParent !== null) {
        e.preventDefault();
        button.click();
      }
    };
    globalThis.window.addEventListener('keydown', down);
    return () => {
      globalThis.window.removeEventListener('keydown', down);
    };
  }, []);
  return null;
}
