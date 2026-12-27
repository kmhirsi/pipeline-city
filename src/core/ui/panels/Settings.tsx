// The SETTINGS window (docs/pipeline-city-nav-ui, screen 03; ticket #38): one window for the picture and the interface, opened from the main
// menu, the game menu or the Build and Gallery screens. A list of five groups at the left (Quality, Display, Light, Detail, Interface), the rows
// of the open group at the right. Each row is a name, one line of help and a control. Tab reaches the group list; ↑ ↓ move between the groups
// and → goes to the rows. In the rows: ↑ ↓ move between rows and ← → change the value of the row. Hold to peek fades the whole layer (mouse,
// keyboard or touch). Every change applies at once. Done and Esc return to the opener (`openSettings`, `closeSettings` in state.ts).
// The settings live in `app/graphics.ts`, the words in `graphicsui.ts`, the rows in `settingsRows.ts`, the keys in `settingsKeys.ts`.
// Styles: shell.css (Settings). `st-peek`, `st-now` and `pl-back` are the hooks of the tools.
/* oxlint-disable import/max-dependencies -- the screen joins the settings stores, the cues and its own row, key and rail modules */
import { useEffect, useState } from 'preact/hooks';
import * as appGraphics from '@/app/graphics';
import { must } from '@/core/sim/must';
import type { VNode } from 'preact';

import { closeSettings, settingsOpen } from '../state';

import { Icon } from '../kit/Icons';
import { PanelHead } from '../kit/Panel';
import { KeyHints } from '../kit/Pipeline';
import { settingsKeyDown, useOpening, usePeekRelease, useScreenFocus } from './settingsKeys';
import { rail, rowList, slideTo } from './settingsParts';
import * as settingsRows from './settingsRows';
import { change } from './settingsChange';
import * as settingsnav from './settingsnav';
import { peeking } from './underScreen';

const HINTS: Parameters<typeof KeyHints>[0]['items'] = [
  [['↑', '↓'], 'Option'],
  [['←', '→'], 'Value'],
];

function footer(setPeek: (next: (held: boolean) => boolean) => void) {
  const peekOn = (ev: settingsnav.PeekEvent): void => {
    setPeek((held) => settingsnav.peekHeld(held, ev));
  };
  return (
    <footer class="k-foot sw-foot">
      <KeyHints items={HINTS} />
      <button
        type="button"
        class="k-btn st-peek"
        data-cue="ui_click"
        onPointerDown={(e) => {
          if (e.button === 0) {
            peekOn({ type: e.type, pointerType: e.pointerType });
          }
        }}
        onPointerLeave={(e) => {
          peekOn({ type: e.type, pointerType: e.pointerType });
        }}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            peekOn({ type: e.type, key: e.key });
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
        }}
      >
        <Icon name="eye" size={15} />
        Hold to peek
      </button>
      <button type="button" class="k-btn" data-cue="ui_click" onClick={appGraphics.resetGraphics}>
        Reset
      </button>
      <button type="button" class="k-btn primary pl-back" data-cue="ui_back" onClick={closeSettings}>
        Done
      </button>
    </footer>
  );
}

/** The screen while it is open: the screen mounts on each opening, so its tab and row start fresh. */
export function SettingsScreen(): VNode | null {
  return settingsOpen.value ? <Settings /> : null;
}

/** The open tab and the chosen row; a new tab starts on its first row. */
function useTabRow() {
  const [tab, setTab] = useState(0);
  const [row, setRow] = useState(0);
  const selectTab = (i: number): void => {
    setTab(i);
    setRow(0);
  };
  return { tab, row, setRow, selectTab };
}

/** Hold to peek. (Over the main menu the room's lamps are down behind this screen: a look at the room has them on.) */
function usePeek() {
  const [peek, setPeek] = useState(false);
  usePeekRelease(peek, setPeek);
  useEffect(() => {
    peeking.value = peek;
    return () => {
      peeking.value = false;
    };
  }, [peek]);
  return [peek, setPeek] as const;
}

export function Settings(): VNode {
  const { root, focusTab, focusRow } = useScreenFocus();
  const { tab, row, setRow, selectTab } = useTabRow();
  const [peek, setPeek] = usePeek();
  const { id } = must(settingsnav.SETTINGS_TABS[tab], `settings tab ${tab}`);
  const rows = settingsRows.rowsOf(id, appGraphics.graphics.value);
  // Opens on Quality with the rail focused.
  useOpening(root, () => {
    focusTab(0);
  });

  const changeRow = (i: number, dir: 1 | -1): void => {
    change(must(rows[i], `settings row ${i}`), dir, slideTo);
  };
  const onKey = (e: KeyboardEvent): void => {
    const at = { tab, row, rowCount: rows.length, focusTab, focusRow, selectTab, setRow, changeRow };
    settingsKeyDown(e, at);
  };

  const f = appGraphics.frameStats.value;
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a full screen layer that takes the keys
    <div
      class={`pl-menu settings ${peek ? 'peek' : ''}`}
      ref={root}
      onKeyDown={onKey}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div class="sw-win k-plate lit">
        <PanelHead
          icon="sliders"
          title="Settings"
          sub="Kept on this device, not in the save"
          closeLabel="Close settings"
          onClose={closeSettings}
        />
        <div class="sw-main">
          {rail(tab, selectTab)}
          {rowList({ id, rows, row, setRow, f })}
        </div>
        {footer(setPeek)}
      </div>
    </div>
  );
}
