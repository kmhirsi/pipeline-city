import type { VNode } from 'preact';
import { playCue } from '@/app/audio/engine';
import { sliderStep } from '@/app/audio/uiCues';
import type * as appGraphics from '@/app/graphics';
import { Icon } from '../kit/Icons';
import { seekValue } from './settingsChange';
import type * as settingsRows from './settingsRows';
import * as settingsnav from './settingsnav';

// The parts of the SETTINGS window (Settings.tsx): the rows, the group list and the list of the open group. They are render functions.

/** The mark of each group on the list. */
const TAB_ICON: Record<settingsnav.SettingsTabId, Parameters<typeof Icon>[0]['name']> = {
  quality: 'gauge',
  display: 'screen',
  light: 'sun',
  detail: 'layers',
  interface: 'panel',
};

/** Sets a slider. A volume slider plays a sample at each 5 % step, so the player hears the new level; the others are silent. */
export function slideTo(r: settingsRows.SlideRow, v: number): void {
  const moved = sliderStep(r.min, r.max, v) !== sliderStep(r.min, r.max, r.value);
  r.set(v);
  if (moved && r.key.startsWith('vol-')) {
    playCue('ui_value_change');
  }
}

/** Where a row sits in the open tab. */
interface Place {
  i: number;
  on: boolean;
  setRow: (i: number) => void;
}

const rowName = (r: settingsRows.Row) => (
  <span class="sw-name">
    <b>{r.label}</b>
    <span class="sw-help">{r.help}</span>
  </span>
);

function pickRow(r: settingsRows.PickRow, { i, on, setRow }: Place) {
  const tabIndex = on ? 0 : -1;
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the row takes the focus and tells the screen
    <div
      key={r.key}
      class={`sw-row ${on ? 'at' : ''}`}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
      role="group"
      aria-label={r.label}
      data-row={i}
      tabIndex={tabIndex}
      onFocus={() => {
        setRow(i);
      }}
    >
      {rowName(r)}
      <span class="k-seg sw-vals" role="radiogroup" aria-label={r.label}>
        {r.options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a styled button in a radio group: an input has no text content
            role="radio"
            tabIndex={-1}
            aria-checked={id === r.value}
            class={id === r.value ? 'on' : ''}
            data-cue="ui_value_change"
            onClick={() => {
              setRow(i);
              r.set(id);
            }}
          >
            {text}
          </button>
        ))}
      </span>
    </div>
  );
}

function slideRow(r: settingsRows.SlideRow, { i, on, setRow }: Place) {
  const frac = (r.value - r.min) / (r.max - r.min);
  const text = `${Math.round(r.value * 100)} %`;
  return (
    <div
      key={r.key}
      class={`sw-row ${on ? 'at' : ''}`}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a drawn slider with a name, help and value: a range input holds none
      role="slider"
      aria-label={r.label}
      aria-valuemin={r.min}
      aria-valuemax={r.max}
      aria-valuenow={r.value}
      aria-valuetext={text}
      data-row={i}
      tabIndex={on ? 0 : -1}
      onFocus={() => {
        setRow(i);
      }}
    >
      {rowName(r)}
      <span
        class="sw-track"
        onPointerDown={(e) => {
          if (e.button !== 0) {
            return;
          }
          setRow(i);
          e.currentTarget.setPointerCapture(e.pointerId);
          slideTo(r, seekValue(r, e.currentTarget, e.clientX));
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            slideTo(r, seekValue(r, e.currentTarget, e.clientX));
          }
        }}
      >
        <i class="sw-fill" style={{ width: `${frac * 100}%` }} />
        <i class="sw-thumb" style={{ left: `${frac * 100}%` }} />
      </span>
      <b class="sw-num">{text}</b>
    </div>
  );
}

const actRow = (r: settingsRows.ActRow, { i, on, setRow }: Place) => (
  <button
    key={r.key}
    type="button"
    class={`sw-row sw-act ${on ? 'at' : ''}`}
    data-cue="ui_click"
    data-row={i}
    tabIndex={on ? 0 : -1}
    onFocus={() => {
      setRow(i);
    }}
    onClick={r.run}
  >
    {rowName(r)}
    <span class="sw-go" aria-hidden="true">
      <Icon name="redo" size={16} />
    </span>
  </button>
);

function rowEl(r: settingsRows.Row, at: Place) {
  if (r.kind === 'pick') {
    return pickRow(r, at);
  }
  return r.kind === 'slide' ? slideRow(r, at) : actRow(r, at);
}

export const rail = (tab: number, selectTab: (i: number) => void): VNode => (
  <div class="sw-rail" role="tablist" aria-label="Settings groups" aria-orientation="vertical">
    {settingsnav.SETTINGS_TABS.map((t, i) => (
      <button
        key={t.id}
        type="button"
        role="tab"
        id={`st-tab-${t.id}`}
        aria-selected={i === tab}
        aria-controls="st-list"
        tabIndex={i === tab ? 0 : -1}
        class={`sw-tab ${i === tab ? 'on' : ''}`}
        data-cue="ui_tab_switch"
        onClick={() => {
          selectTab(i);
        }}
      >
        <Icon name={TAB_ICON[t.id]} size={18} />
        {t.name}
      </button>
    ))}
  </div>
);

/** The open tab: its rows. */
interface ListView {
  id: settingsnav.SettingsTabId;
  rows: settingsRows.Row[];
  row: number;
  setRow: (i: number) => void;
  /** The frame figures under the Quality tab. */
  f: typeof appGraphics.frameStats.value;
}

export const rowList = ({ id, rows, row, setRow, f }: ListView): VNode => (
  <div class="sw-list" id="st-list" role="tabpanel" aria-labelledby={`st-tab-${id}`}>
    {rows.map((r, i) => rowEl(r, { i, on: i === row, setRow }))}
    {id === 'quality' && (
      <p class="st-now sw-now">
        <span>
          <i>Now</i>
          <b>{f.fps ? Math.round(f.fps) : '--'} fps</b>
        </span>
        <span>
          <i>Frame time</i>
          <b>{f.ms ? f.ms.toFixed(1) : '--'} ms</b>
        </span>
        <span>
          <i>Drawn at</i>
          <b>{f.w ? `${f.w} × ${f.h}` : '--'}</b>
        </span>
      </p>
    )}
  </div>
);
