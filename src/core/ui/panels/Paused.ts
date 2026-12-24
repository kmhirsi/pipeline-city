/* oxlint-disable import/max-dependencies -- the Paused screen puts its rows, items, view, keys and the save loading together, each in its own module */
import * as preact from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { snapshot } from '@/app/store';
import type { Snapshot } from '@/worker/game/game';
import { fmtTicks } from '../logic';
import { mouseMayMoveFocus } from '../menuNav';
import { DisplayTitle, KeyHints, TraceLayer } from '../kit/Pipeline';
import { PHONE_QUERY } from '../kit/pipelineMarks';
import { gameMenuOpen, tutorial } from '../state';
import { loadFromFile } from './loadgame';
import { itemsOf } from './pausedItems';
import { onPausedKey, onPausedOpen } from './pausedKeys';
import { pauseRows } from './pausedRows';
import { savedToast, spine } from './pausedView';

export { escTarget } from './pausedKeys';

// The PAUSED screen: the in-game menu, opened by Esc or the Menu button. The main menu's column of rows over the frozen game: Resume, Save now,
// Files, Settings, Help, Main menu. Each row starts with an icon. Files and Help open a list under their row (Files: export, import, new game;
// Help: the controls, the tutorial, the hints). It holds the clock while it is open (state.ts). Keys: ↑ ↓ move, Enter opens, → opens a list,
// ← or Esc closes it, Esc then closes the menu. Styles: shell.css ("The menus", "The pause menu") over the older rules of ui.css.
// Parts: pausedRows.ts, pausedItems.ts, pausedView.ts, pausedKeys.ts.

/** The spine labels, top to bottom. */
export const PAUSE_SPINE = ['Resume', 'Save now', 'Files', 'Settings', 'Help', 'Main menu'] as const;

/** What a screen reader hears when the screen opens. */
export const PAUSED_ANNOUNCE = 'Paused. Clock stopped.';

const HINTS: Parameters<typeof KeyHints>[0]['items'] = [
  [['↑', '↓'], 'Move'],
  [['Enter'], 'Open'],
  [['Esc'], 'Resume'],
];

/** The labels of the two lists. `inTutorial`: Skip tutorial is listed while the tutorial runs. */
export function utilityLists(inTutorial = false): { files: string[]; help: string[] } {
  return {
    files: ['Export game', 'Import game', 'New game'],
    help: inTutorial
      ? ['Controls', 'Replay tutorial', 'Skip tutorial', 'Show hints again']
      : ['Controls', 'Replay tutorial', 'Show hints again'],
  };
}

/** What the HUD tells the screen about a feature, so core code imports none: whether a tutorial step is on. */
export interface PausedFeatures {
  tutorialOn: (s: Snapshot) => boolean;
}
const NO_FEATURES: PausedFeatures = { tutorialOn: () => false };

type ItemCtx = Parameters<typeof itemsOf>[1];
type ViewCtx = Parameters<typeof spine>[1];
type Branch = ViewCtx['branch'];

/** The live state of the open screen, drawn by `layer`. */
interface PausedState {
  readonly root: { current: HTMLDivElement | null };
  readonly fileInput: { current: HTMLInputElement | null };
  readonly saved: boolean;
  readonly phone: boolean;
  readonly close: () => void;
  readonly rows: ReturnType<typeof pauseRows>;
  readonly view: ViewCtx;
  readonly onKey: (e: KeyboardEvent) => void;
}

/** The open utility list. Its ref is read by the Esc handler, which closes the list before the screen. */
function useBranch() {
  // oxlint-disable-next-line react/hook-use-state -- `setBranch` below also writes the ref
  const [branch, setBranchState] = useState<Branch>(null);
  const branchRef = useRef<Branch>(null);
  const setBranch = (b: Branch) => {
    branchRef.current = b;
    setBranchState(b);
  };
  return { branch, branchRef, setBranch };
}

/** The screen's state and handlers. The first row takes focus when it opens; Esc and outside-click handlers are live while it is open. */
function usePaused(s: Snapshot | null, open: boolean, features: PausedFeatures): PausedState {
  const root = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastKey = useRef<number | null>(null);
  const [saved, setSaved] = useState(false);
  // The focused row: its place in the spine.
  const [at, setAt] = useState(0);
  const { branch, branchRef, setBranch } = useBranch();
  // The phone layout has no key hints (SPEC §6.1).
  const phone = globalThis.matchMedia?.(PHONE_QUERY).matches ?? false;
  void tutorial.value; // (the tutorial state is read here, so the screen draws again when a step changes)
  const lists = utilityLists(s !== null && features.tutorialOn(s));
  const close = () => {
    setBranch(null);
    gameMenuOpen.value = false;
  };
  const hold = (g: number) => {
    if (mouseMayMoveFocus(lastKey.current, Date.now())) {
      setAt(g);
    }
  };
  const items: ItemCtx = { s, close, pickFile: () => fileInput.current?.click() };
  useEffect(() => {
    if (!open) {
      setBranch(null);
    }
    return open ? onPausedOpen({ root, setAt, branchRef, setBranch, close }) : undefined;
    // (re-run only when the screen opens or closes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // A list opened from its row takes focus on its first entry.
  useEffect(() => {
    if (branch) {
      root.current?.querySelector<HTMLElement>(`#pl-${branch} [role="menuitem"]`)?.focus();
    }
  }, [branch]);
  const view: ViewCtx = { at, branch, hold, items: (b) => itemsOf(lists[b], items) };
  const onKey = (e: KeyboardEvent) => {
    onPausedKey(e, { root, lastKey, setAt });
  };
  const rows = pauseRows({ saved, setSaved, close, branch, setBranch });
  return { root, fileInput, saved, phone, close, rows, view, onKey };
}

/** The title, the spine, the key hints and the trace of the open screen. */
function stack(p: PausedState, state: Snapshot) {
  const title = preact.h(DisplayTitle, { lines: ['Paused'], meta: `Clock stopped at ${fmtTicks(state.baseTick)}` });
  const hints = !p.phone && preact.h(KeyHints, { items: HINTS });
  const trace = preact.h(TraceLayer, { root: p.root, at: p.view.at });
  return preact.h('div', { class: 'pl-stack' }, title, spine(p.rows, p.view), hints, trace);
}

/** The open screen: the hidden file input of Import game, the "saved" toast and the stack. */
function layer(p: PausedState, state: Snapshot) {
  const onFile = (e: preact.TargetedEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const f = input.files?.[0];
    if (f) {
      void loadFromFile(f);
    }
    input.value = '';
    p.close();
  };
  const input = preact.h('input', {
    ref: p.fileInput,
    type: 'file',
    accept: 'application/json,.json',
    hidden: true,
    'data-cue': 'silent',
    onChange: onFile,
  });
  const toast = p.saved && savedToast();
  const props = { class: 'pl-menu paused', 'data-cue': 'ui_panel_open', ref: p.root, onKeyDown: p.onKey };
  return preact.h('div', props, input, toast, stack(p, state));
}

/** The Paused screen. Shows only while the menu is open (`gameMenuOpen`); its live region is always mounted, so the status is announced. */
export function Paused({ features = NO_FEATURES }: { features?: PausedFeatures } = {}): preact.VNode {
  const s = snapshot.value;
  const open = gameMenuOpen.value;
  const p = usePaused(s, open, features);
  return preact.h(
    preact.Fragment,
    null,
    // the live region is always mounted, so the status is announced when the screen opens
    preact.h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite' }, open ? PAUSED_ANNOUNCE : ''),
    open && s ? layer(p, s) : null,
  );
}
