// The entries of the two lists that a row of the Paused screen opens (Files, Help): one builder per label (Paused.ts).

import { batch } from '@preact/signals';
import { exportSave } from '@/app/store';
import type { Snapshot } from '@/worker/game/game';
import type { Icon } from '../kit/Icons';
import { openControlsFromMenu, replayTutorial, resetHints, skipTutorial } from '../state';
import { openNewGame } from './newGameState';

type IconId = Parameters<typeof Icon>[0]['name'];

/** A row of a list: its icon, its text, its title and its action. */
export interface Item {
  label: string;
  icon: IconId;
  title?: string;
  danger?: boolean;
  run: () => void;
}

/** What the builders read: the snapshot and the screen's own actions. */
export interface ItemCtx {
  readonly s: Snapshot | null;
  readonly close: () => void;
  readonly pickFile: () => void;
}

/** The entry for a label. */
type Make = (label: string, c: ItemCtx) => Item;

/** An action that closes the screen after it runs. */
const thenClose = (c: ItemCtx, act: () => void) => () => {
  act();
  c.close();
};

/** An action that closes the screen before it runs, in one step: a screen it opens keeps the clock held. */
const closeThen = (c: ItemCtx, act: () => void) => () => {
  batch(() => {
    c.close();
    act();
  });
};

const FILES: Record<string, Make> = {
  'Export game': (label, c) => ({
    label,
    icon: 'export',
    title: 'Download your game as a file',
    run: thenClose(c, () => {
      exportSave();
    }),
  }),
  'Import game': (label, c) => ({ label, icon: 'import', title: 'Load a game file', run: c.pickFile }),
  'New game': (label, c) => ({
    label,
    icon: 'plus',
    title: 'Start a fresh game (asks first)',
    danger: true,
    run: closeThen(c, () => {
      openNewGame();
    }),
  }),
};

const HELP: Record<string, Make> = {
  // Controls leaves the menu for its own screen: the clock stays held, and Back returns to the Help row.
  Controls: (label) => ({
    label,
    icon: 'list',
    title: 'Every key and mouse move (press ? any time)',
    run: () => {
      openControlsFromMenu();
    },
  }),
  'Replay tutorial': (label, c) => ({
    label,
    icon: 'reset',
    title: 'Run the tutorial again from the start',
    run: thenClose(c, () => {
      if (c.s) {
        replayTutorial(c.s);
      }
    }),
  }),
  'Skip tutorial': (label, c) => ({ label, icon: 'skip', title: 'Stop the tutorial', run: thenClose(c, skipTutorial) }),
  'Show hints again': (label, c) => ({
    label,
    icon: 'eye',
    title: 'Show the hints you have dismissed',
    run: thenClose(c, resetHints),
  }),
};

const ITEMS: Record<string, Make> = { ...FILES, ...HELP };

/** The entries of a list for its labels. */
export function itemsOf(labels: readonly string[], c: ItemCtx): Item[] {
  return labels.flatMap((l) => {
    const make = ITEMS[l];
    return make ? [make(l, c)] : [];
  });
}
