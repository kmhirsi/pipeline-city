import type { VNode } from 'preact';
import { loadFromFile } from './loadgame';
import type { menuRows } from './menuRows';

// The menu's parts are render functions, not components: the tests call `MainMenu` and read the buttons from the tree it returns.

type MenuRow = ReturnType<typeof menuRows>[number];
interface FileInput {
  current: HTMLInputElement | null;
}

interface NavView {
  rows: MenuRow[];
  /** The chosen row. */
  at: number;
  onEnter: (g: number) => void;
  onHover: (g: number) => void;
  fileIn: FileInput;
  /** How far the 3D world is loaded, 0 to 1. */
  share: number;
}

/** A row: a plain button. Its node on the trace is hidden from a screen reader, so the button's name is its label and meta. */
function menuRow(r: MenuRow, g: number, { at, onEnter, onHover, fileIn }: NavView) {
  return (
    <button
      type="button"
      key={r.key}
      class={`mm-btn ${r.hero === true ? 'hero' : ''} ${at === g ? 'at' : ''}`}
      disabled={r.disabled}
      data-group={g}
      data-cue={r.starts === true ? 'ui_confirm' : 'ui_click'}
      data-cue-next={r.opens === true ? 'ui_transition_in' : undefined}
      onPointerEnter={() => {
        onHover(g);
      }}
      onFocus={() => {
        onEnter(g);
      }}
      onClick={r.run ?? (() => fileIn.current?.click())}
    >
      <i class="mm-node" aria-hidden="true" />
      <span class="mm-label">{r.label}</span>
      {r.meta !== undefined && r.meta !== '' && <span class="mm-meta"> {r.meta}</span>}
    </button>
  );
}

/** The hidden input that Load file opens. */
function hiddenFileInput(fileIn: FileInput) {
  return (
    <input
      ref={fileIn}
      type="file"
      accept="application/json,.json"
      hidden
      data-cue="silent"
      onChange={(e) => {
        const f = e.currentTarget.files?.[0];
        if (f) {
          void loadFromFile(f);
        }
        e.currentTarget.value = '';
      }}
    />
  );
}

/** The nav: the trace, which fills with the load, and the rows on it. */
export function menuNav(view: NavView): VNode {
  return (
    <nav class="mm-rows" aria-label="Main menu">
      <i class="mm-line" style={{ '--share': view.share.toFixed(3) }} aria-hidden="true" />
      {view.rows.map((r, g) => menuRow(r, g, view))}
      {hiddenFileInput(view.fileIn)}
    </nav>
  );
}
