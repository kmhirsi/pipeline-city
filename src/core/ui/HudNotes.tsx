// The HUD's own notes in the lane under the level: slow motion, and the player's pause.

import type { JSX } from 'preact';
import { crash, snapshot, speed, togglePause, toggleZoomSlow, zoomSlowdown } from '../../app/store';
import { Icon } from './kit/Icons';
import { holdActive } from './state';

/**
 * Zoomed in, the machine is shown in slow motion so a block can be followed: a note under the top centre tab says so, and its button turns
 * the slow motion off (Settings, Interface has the same switch). A machine that is off has nothing to slow down.
 */
export function SlowNote(): JSX.Element | null {
  const slow = zoomSlowdown.value,
    isOn = snapshot.value?.powered === true;
  return isOn && slow < 0.97 && speed.value !== 0 ? (
    <div
      class="slow-note k-toast k-plate"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="clock" size={15} />
      <b>Slow motion</b>
      <span>The chip runs at {Math.round(slow * 100)}% speed this close</span>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        title="Slow motion when zoomed in: on (click to turn off; Settings, Interface turns it back on)"
        onClick={toggleZoomSlow}
      >
        Turn off
      </button>
    </div>
  ) : null;
}

/**
 * The player's own pause: a quiet line under the level, never a dim scene (they paused to look and to build). A message that holds the clock
 * says so itself (kit/Held.tsx), and so does the crash screen.
 */
export function PausedNote(): JSX.Element | null {
  return speed.value === 0 && !holdActive.value && crash.value === null ? (
    <div
      class="pause-note k-toast k-plate"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="pause" size={15} />
      <b>Paused</b>
      <span>
        The clock is stopped.<span class="pn-more"> You can still build.</span>
      </span>
      <button type="button" class="k-link" data-cue="silent" title="Resume (Space)" onClick={togglePause}>
        Resume
      </button>
      <kbd class="k-kbd s">Space</kbd>
    </div>
  ) : null;
}
