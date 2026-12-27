/* oxlint-disable import/max-dependencies -- the screen uses the kit, the menu keys and the save facts, each in its own module */
import type { VNode } from 'preact';
import { batch } from '@preact/signals';
import { useRef, useState, useEffect } from 'preact/hooks';
import { autosaveOffer, snapshot, startNewGame } from '@/app/store';
import { gameMenuOpen, resetTutorial } from '../state';
import { cycleValue, moveFocus } from '../menuNav';
import { PanelHead } from '../kit/Panel';
import { focusedElement } from '../focused';
import { foot, modeCard, MODES, optionRow, optionsFor, WB } from './newGameParts';
import { newGameMode, newGameOpen } from './newGameState';
import { must } from '@/core/sim/must';
import { saveFacts } from './loadgame';

// The NEW GAME window (docs/pipeline-city-nav-ui, screen 02): one window over the room. Two mode cards (Campaign, Sandbox), one option under them
// (the tutorial, or what a sandbox starts with) and one Start button. Two clicks reach a game: New game on the menu, then Start. Start asks
// nothing; the warn line says what it replaces. Keys: ← → change the mode or the option, ↑ ↓ move between the cards, the option and Start,
// Enter starts, Esc goes back. Styles: shell.css (New game).

type Mode = (typeof MODES)[number];

interface Choices {
  mode: Mode;
  tutorialOn: boolean;
  assembled: boolean;
}

function selectedFor(g: number, { mode, tutorialOn, assembled }: Choices): number {
  if (g === 0) {
    return MODES.indexOf(mode);
  }
  const first = mode === 'campaign' ? tutorialOn : assembled;
  return first ? 0 : 1;
}

/** The label of the Start button, and what the start replaces. */
function startText(running: boolean, save: typeof autosaveOffer.value): { label: string; warn: string | null } {
  if (running) {
    return { label: 'Discard game and start', warn: 'Discards the game you are playing.' };
  }
  if (save) {
    return { label: 'Replace save and start', warn: `Overwrites your autosave: ${saveFacts(save)}` };
  }
  return { label: 'Start', warn: null };
}

interface Root {
  current: HTMLDivElement | null;
}
const focusValue = (root: Root, g: number, i: number) =>
  root.current?.querySelector<HTMLElement>(`[data-group="${g}"][data-i="${i}"]`)?.focus();

// Back and Esc return to the opener: in game, that is the Game menu (Hud.tsx), which shows again (batch: the clock stays held).
function close() {
  batch(() => {
    newGameOpen.value = false;
    if (snapshot.value !== null) {
      gameMenuOpen.value = true;
    }
  });
}

function start({ mode, tutorialOn, assembled }: Choices) {
  newGameOpen.value = false;
  if (mode === 'campaign') {
    resetTutorial(tutorialOn); // every new campaign asks, so a replayed or declined tutorial never carries over
  }
  startNewGame(mode === 'sandbox' ? { sandbox: true, preassembled: assembled, maxed: assembled } : {});
}

/** The choices. Each opening starts on the asked mode, with its card focused. */
function useChoices(open: boolean) {
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(newGameMode.value);
  const [assembled, setAssembled] = useState(true);
  const [tutorialOn, setTutorialOn] = useState(true);

  const selected = (g: number): number => selectedFor(g, { mode, tutorialOn, assembled });
  const pick = (g: number, i: number) => {
    if (g === 0) {
      setMode(must(MODES[i], `game mode ${i}`));
    } else if (mode === 'campaign') {
      setTutorialOn(i === 0);
    } else {
      setAssembled(i === 0);
    }
  };

  // Opens on the chosen mode, with its card focused.
  useEffect(() => {
    if (!open) {
      return;
    }
    const m = newGameMode.value;
    setMode(m);
    root.current?.querySelector<HTMLElement>(`[data-group="0"][data-i="${MODES.indexOf(m)}"]`)?.focus();
    // (runs once per opening)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return { root, mode, assembled, tutorialOn, selected, pick };
}

type Screen = ReturnType<typeof useChoices>;

/** ↑ ↓ to a group: the Start button itself, or the chosen value of a radio group. */
function focusGroup({ root, selected }: Screen, g: number) {
  if (g === WB) {
    root.current?.querySelector<HTMLElement>(`[data-group="${WB}"]`)?.focus();
  } else {
    focusValue(root, g, selected(g));
  }
}

/** ← → change the value of a radio group. */
function valueKey({ root, mode, selected, pick }: Screen, g: number, key: string) {
  const i = cycleValue(optionsFor(g, mode).length, selected(g), key);
  pick(g, i);
  focusValue(root, g, i);
}

/** Enter on a card or an option starts the game. A start that replaces something only takes the focus: the next Enter starts. */
function enterKey({ root }: Screen, destructive: boolean) {
  const go = root.current?.querySelector<HTMLElement>(`[data-group="${WB}"]`);
  if (destructive) {
    go?.focus();
  } else {
    go?.click();
  }
}

function screenKey(screen: Screen, e: KeyboardEvent, destructive: boolean) {
  if (e.key === 'Escape') {
    e.preventDefault();
    close();
    return;
  }
  const focused = focusedElement();
  if (e.key === 'Enter' && focused?.getAttribute('role') === 'radio') {
    e.preventDefault();
    enterKey(screen, destructive);
    return;
  }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    return;
  }
  e.preventDefault();
  const g = Number(focused?.dataset['group']);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (g === 0 || g === 1) {
      valueKey(screen, g, e.key);
    }
    return;
  }
  focusGroup(screen, moveFocus(3, g, e.key));
}

// The parts (cards, option row, foot) are render functions in newGameParts.tsx: the tests call `NewGameScreen` and read the buttons from the tree it returns.

export function NewGameScreen(): VNode | null {
  const open = newGameOpen.value;
  const screen = useChoices(open);
  const save = autosaveOffer.value;
  const running = snapshot.value !== null;

  if (!open) {
    return null;
  }

  const { label, warn } = startText(running, save);
  const destructive = running || save !== null;

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the screen takes the keys of the focused controls inside it
    <div
      class={`pl-menu newgame ${running ? 'ingame' : ''}`}
      ref={screen.root}
      onKeyDown={(e) => {
        screenKey(screen, e, destructive);
      }}
    >
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state */}
      <div class="ng-win k-plate lit" role="dialog" aria-modal="true" aria-label="New game">
        <PanelHead
          icon="plus"
          title="New game"
          sub="Choose how to play. You can start another game at any time."
          closeLabel="Close new game"
          onClose={close}
        />
        <div class="ng-body">
          <div class="ng-modes" role="radiogroup" aria-label="Game type">
            {MODES.map((m, i) => modeCard(screen, m, i))}
          </div>
          {optionRow(screen)}
        </div>
        {foot({
          label,
          warn,
          destructive,
          onBack: close,
          onStart: () => {
            start(screen);
          },
        })}
      </div>
    </div>
  );
}
