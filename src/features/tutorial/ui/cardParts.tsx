// The parts of the step card around its dialogue: the head, the meter and the buttons.

import type { VNode } from 'preact';
import type { StepView } from './tutorialView';

export function CardHead({
  label,
  offscreen,
  showMe,
  skip,
}: {
  label: string;
  offscreen: boolean;
  showMe: () => void;
  skip: () => void;
}): VNode {
  return (
    <div class="thead">
      <span class="mute">{label}</span>
      <span class="tbtns">
        {offscreen && (
          <button
            type="button"
            class="link"
            data-cue="ui_click"
            onClick={showMe}
            title="Fly the camera to what this step is about"
          >
            Show me
          </button>
        )}
        <button
          type="button"
          class="link"
          data-cue="ui_back"
          onClick={skip}
          title="Hide this guide. The menu replays the tutorial."
        >
          Skip
        </button>
      </span>
    </div>
  );
}

export function Meter({ pct, label }: { pct: number; label: string }): VNode {
  return (
    <div
      class="tmeter"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a meter drawn with a span and its fill, not a picture file
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`Client base ${label}`}
    >
      <span class="tbar">
        <i style={{ width: `${pct}%` }} />
      </span>
      <span class="mute">{label}</span>
    </div>
  );
}

/** A step with a button of its own (the last card, the second PC's guide); the others at the side wait for the player's actions. */
export function CardActions({ action }: Pick<StepView, 'action'>): VNode | null {
  if (action === null) {
    return null;
  }
  return (
    <div class="pactions">
      <button type="button" class="primary" data-cue="ui_confirm" onClick={action.run}>
        {action.label}
      </button>
    </div>
  );
}
