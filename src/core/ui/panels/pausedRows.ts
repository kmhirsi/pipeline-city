// The six rows of the Paused screen's spine: Resume, Save now, Files, Settings, Help, Main menu (Paused.ts). Files and Help open a list.

import { batch } from '@preact/signals';
import { autosaveAt, saveNow, saving } from '@/app/store';
import type { Icon } from '../kit/Icons';
import { menuReturnFocus, openSettings } from '../state';
import { leaveGame } from '../leave';
import { menuTrigger } from './pausedKeys';

type IconId = Parameters<typeof Icon>[0]['name'];

/** A list that a row opens. */
export type Branch = 'files' | 'help';

export interface Row {
  label: string;
  icon: IconId;
  meta?: string;
  hero?: boolean;
  title?: string;
  /** The key that does the same as the row, shown at its right. */
  key?: string;
  /** The row opens this list and does not run. */
  branch?: Branch;
  /** The row stands apart from the rows over it. */
  apart?: boolean;
  run: () => void;
}

/** What the rows read and do: the "saved" flash, the open list and the screen's close. */
export interface RowCtx {
  readonly saved: boolean;
  readonly setSaved: (v: boolean) => void;
  readonly close: () => void;
  readonly branch: Branch | null;
  readonly setBranch: (b: Branch | null) => void;
}

function savedAgo(at: number): string {
  const secs = Math.round((Date.now() - at) / 1000);
  if (secs < 60) {
    return `saved ${Math.max(0, secs)} s ago`;
  }
  const min = Math.floor(secs / 60);
  return min < 60 ? `saved ${min} min ago` : `saved ${Math.floor(min / 60)} h ago`;
}

/** The meta of Save now: how long ago the game was saved (SPEC §5.10, the sample "saved 10 s ago"). */
function saveMeta(busy: boolean, justSaved: boolean, at: number | null): string {
  if (busy) {
    return 'saving…';
  }
  if (justSaved) {
    return 'saved just now';
  }
  return at === null ? 'not saved yet' : savedAgo(at);
}

const resumeRow = (c: RowCtx): Row => ({
  label: 'Resume',
  icon: 'play',
  hero: true,
  key: 'Esc',
  title: 'Resume the game at the speed it ran at',
  run: () => {
    c.close();
    menuTrigger()?.focus();
  },
});

const saveRow = (c: RowCtx): Row => ({
  label: 'Save now',
  icon: 'save',
  meta: saveMeta(saving.value, c.saved, autosaveAt.value),
  title: 'Save the game now. It also saves by itself every 10 seconds.',
  run: () => {
    saveNow(() => {
      c.setSaved(true);
      setTimeout(() => {
        c.setSaved(false);
      }, 1800);
    });
  },
});

/** A row that opens its list, and closes it when it is open. */
const branchRow = (c: RowCtx, branch: Branch, row: Pick<Row, 'label' | 'icon' | 'meta' | 'title'>): Row => ({
  ...row,
  branch,
  run: () => {
    c.setBranch(c.branch === branch ? null : branch);
  },
});

// Settings leaves the menu for its own screen: the clock stays held (batch: no resume between the two writes).
const settingsRow = (c: RowCtx): Row => ({
  label: 'Settings',
  icon: 'sliders',
  title: 'Picture, light, detail, sound and the interface size',
  run: () => {
    batch(() => {
      c.close();
      menuReturnFocus.value = 'Settings';
      openSettings('paused');
    });
  },
});

const MAIN_ROW: Row = {
  label: 'Main menu',
  icon: 'home',
  meta: 'saves first',
  apart: true,
  title: 'Save the game and go back to the main menu',
  run: () => {
    leaveGame();
  },
};

/** The rows, top to bottom. */
export const pauseRows = (c: RowCtx): Row[] => [
  resumeRow(c),
  saveRow(c),
  branchRow(c, 'files', {
    label: 'Files',
    icon: 'folder',
    meta: 'export, import, new game',
    title: 'Export or import a game file, or start a new game',
  }),
  settingsRow(c),
  branchRow(c, 'help', {
    label: 'Help',
    icon: 'help',
    meta: 'controls and the tutorial',
    title: 'The list of controls, the tutorial and the hints',
  }),
  MAIN_ROW,
];
