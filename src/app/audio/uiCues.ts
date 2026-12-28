// UI sound mapping (pure). An element names its cue in `data-cue`. Only what the player does plays: hover, focus and a screen change are silent.
// `ui_toggle` (checkbox change: on or off) and `silent` (no click sound) are the two non-cue values.
// uiListener.ts owns the DOM and calls these functions; nothing here touches the DOM or the engine.
import * as tokens from './mixTokens';

export const CUE_ATTR = 'data-cue';

const IDS: ReadonlySet<string> = new Set(tokens.MIX.cues.map((c) => c.id));
export const isCueId = (s: string | null | undefined): s is tokens.CueId => typeof s === 'string' && IDS.has(s);

export type UiEvent = 'click' | 'toggle' | 'value' | 'back';

/**
 * The cue for one UI event on an element whose `data-cue` is `attr` (null: no attribute).
 * `on`: the new state of a checkbox (toggle events). `back` ignores `attr`: Esc plays it wherever the focus is.
 */
export function uiCueFor(ev: UiEvent, attr: string | null, on = false): tokens.CueId | null {
  if (ev === 'back') {
    return 'ui_back';
  }
  // A panel root's open marker plays nothing here: the open cue comes from panelCues.ts or the director, so a click inside the panel stays silent.
  if (attr === null || attr === 'ui_panel_open') {
    return null;
  }
  switch (ev) {
    case 'click': {
      return isCueId(attr) ? attr : null;
    }
    case 'toggle': {
      if (attr !== 'ui_toggle') {
        return null;
      }
      return on ? 'ui_toggle_on' : 'ui_toggle_off';
    }
    case 'value': {
      return attr === 'ui_value_change' ? 'ui_value_change' : null;
    }
    default: {
      return null;
    }
  }
}

/** A slider's 5 % step: 0..20 across its min..max. A volume slider plays a sample when this number changes. */
export function sliderStep(min: number, max: number, value: number): number {
  const span = max - min;
  if (!(span > 0)) {
    return 0;
  }
  return Math.round(((value - min) / span) * 20);
}

/** Tags whose Enter or Space the browser turns into a click itself; the click listener already plays those. */
const NATIVE_ACTIVATION: ReadonlySet<string> = new Set([
  'BUTTON',
  'A',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'SUMMARY',
  'LABEL',
]);

/** True when Enter or Space on this element makes no click, so the key listener must play its cue (a div with role="radio"). */
export function keyNeedsCue(key: string, tagName: string): boolean {
  return (key === 'Enter' || key === ' ') && !NATIVE_ACTIVATION.has(tagName.toUpperCase());
}
