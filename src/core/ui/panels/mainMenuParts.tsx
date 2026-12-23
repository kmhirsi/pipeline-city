import type { VNode } from 'preact';
import { previousAt, startSim } from '@/app/store';
import { saveSummary } from '../logic';
import { RowIcon } from '../kit/Pipeline';
import { openSettings } from '../state';
import { loadFromFile } from './loadgame';
import type { menuRows } from './menuRows';

// The spine's parts are render functions, not components: the tests call `MainMenu` and read the buttons from the tree it returns.

/** A row: a plain button. Its icon cell is hidden from a screen reader, so the button's name is its label and meta. */
type SpineRow = ReturnType<typeof menuRows>[number];

/** What a row takes to be the chosen one: its group, the chosen group, and what moves the chip to it. */
interface RowAt {
  g: number;
  at: number;
  onEnter: (g: number) => void;
}

const rowClass = ({ g, at }: RowAt, more = ''): string => `mm-btn pl-row ${more} ${at === g ? 'pl-chip' : ''}`;

/** Play on the Continue card: it shows what Enter does. The row is the button; this is its picture. */
const PLAY = (
  <span class="pl-go" aria-hidden="true">
    Play<kbd>Enter</kbd>
  </span>
);

function menuRow({ r, ...row }: RowAt & { r: SpineRow }) {
  const { g, onEnter } = row;
  const cont = r.key === 'continue';
  return (
    <button
      type="button"
      key={r.key}
      class={rowClass(row, `${r.hero === true ? 'hero' : ''} ${cont ? 'cont' : ''}`)}
      disabled={r.disabled}
      data-group={g}
      data-cue={cont ? 'ui_confirm' : 'ui_click'}
      data-cue-next={r.key === 'new' || r.key === 'gallery' ? 'ui_transition_in' : undefined}
      onPointerEnter={() => {
        onEnter(g);
      }}
      onFocus={() => {
        onEnter(g);
      }}
      onClick={r.run}
    >
      <RowIcon name={r.icon} />
      <span class="pl-text">
        <span class="pl-label">{r.label}</span>
        {r.meta !== undefined && r.meta !== '' && <span class="pl-meta-row">{r.meta}</span>}
      </span>
      {cont && PLAY}
    </button>
  );
}

function previousSave({ save, ...row }: RowAt & { save: NonNullable<Parameters<typeof startSim>[0]> }) {
  const { g, onEnter } = row;
  return (
    <button
      type="button"
      key="previous"
      class={rowClass(row)}
      data-cue="ui_confirm"
      data-group={g}
      onClick={() => {
        startSim(save);
      }}
      onFocus={() => {
        onEnter(g);
      }}
      onPointerEnter={() => {
        onEnter(g);
      }}
    >
      <RowIcon name="undo" />
      <span class="pl-text">
        <span class="pl-label">Previous save</span>
        <span class="pl-meta-row">{saveSummary(save, previousAt.value, Date.now())}</span>
      </span>
    </button>
  );
}

function settingsButton(row: RowAt) {
  const { g, onEnter } = row;
  return (
    <button
      type="button"
      key="settings"
      class={rowClass(row)}
      data-cue="ui_click"
      data-cue-next="ui_transition_in"
      data-group={g}
      onClick={() => {
        openSettings('menu');
      }}
      onFocus={() => {
        onEnter(g);
      }}
      onPointerEnter={() => {
        onEnter(g);
      }}
    >
      <RowIcon name="sliders" />
      <span class="pl-text">
        <span class="pl-label">Settings</span>
      </span>
    </button>
  );
}

interface FileInput {
  current: HTMLInputElement | null;
}

function loadFileButton({ fileIn, ...row }: RowAt & { fileIn: FileInput }) {
  const { g, onEnter } = row;
  return (
    <button
      type="button"
      key="load"
      class={rowClass(row)}
      data-cue="ui_click"
      data-group={g}
      onClick={() => fileIn.current?.click()}
      onFocus={() => {
        onEnter(g);
      }}
      onPointerEnter={() => {
        onEnter(g);
      }}
    >
      <RowIcon name="folder" />
      <span class="pl-text">
        <span class="pl-label">Load file</span>
      </span>
    </button>
  );
}

/** The hidden input that Load file opens. */
function hiddenFileInput(fileIn: { current: HTMLInputElement | null }) {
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

interface SpineView {
  rows: SpineRow[];
  at: number;
  onEnter: (g: number) => void;
  previous: Parameters<typeof startSim>[0];
  fileIn: FileInput;
}

/** The nav: the rows, then Previous save (when there is one), Load file and Settings. A row's group is its place in the list. */
export function spineNav({ rows, at, onEnter, previous, fileIn }: SpineView): VNode {
  const n = rows.length;
  const afterPrevious = previous ? n + 1 : n;
  return (
    <nav class="pl-spine" aria-label="Main menu">
      {rows.map((r, g) => menuRow({ r, g, at, onEnter }))}
      {previous && previousSave({ g: n, at, onEnter, save: previous })}
      {loadFileButton({ g: afterPrevious, at, onEnter, fileIn })}
      {settingsButton({ g: afterPrevious + 1, at, onEnter })}
      {hiddenFileInput(fileIn)}
    </nav>
  );
}
