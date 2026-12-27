// The HUD's speed rail (the Clock tab, top right): pause and the speed steps.

import type { JSX } from 'preact';
import { lastRunSpeed, speed, togglePause } from '../../app/store';
import { SPEEDS } from '../../worker/protocol';
import { Icon } from './kit/Icons';
import { holdActive, runAt } from './state';

/** What the player reads: the sim's ticks per second over 4 (4 ticks a second is the designed pace, "1x"). */
const speedLabel = (s: number): string => `${s / 4}x`;
const speedTitle = (s: number): string => `Run at ${speedLabel(s)}`;
const runSteps = SPEEDS.filter((x) => x !== 0);
const stepNumbers: readonly number[] = runSteps;
/** The next step of the rail after speed `v`, back to the first one after the last. */
const nextSpeed = (v: number): (typeof SPEEDS)[number] => runSteps[(stepNumbers.indexOf(v) + 1) % runSteps.length] ?? 0;
/** The phone layout (the same breakpoint as ui.css): the rail shows only the current step there. */
const phoneLayout = (): boolean => globalThis.window.matchMedia?.('(max-width: 48em)').matches ?? false;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a click's target is an element
const onButton = (e: Event): boolean => Boolean((e.target as Element).closest('button'));

const pauseText = (v: number, held: boolean): { label: string; title: string } => {
  if (v !== 0) {
    return { label: 'Pause', title: 'Pause (Space)' };
  }
  // A hold (a message, the menu) cannot be lifted here: the button gives no resume hint.
  return held
    ? { label: 'Paused', title: 'Paused: close the message or the menu to go on' }
    : { label: 'Resume', title: 'Resume (Space)' };
};

// The parts below are plain functions, not components: the rail's buttons are direct parts of its tree.

function pauseButton(v: number, held: boolean) {
  const { label, title } = pauseText(v, held);
  return (
    <button
      type="button"
      class="k-ibtn pp"
      data-cue="silent"
      aria-label={label}
      title={title}
      aria-pressed={v === 0}
      aria-disabled={held}
      onClick={() => {
        if (!held) {
          togglePause();
        }
      }}
    >
      <Icon name={v === 0 && !held ? 'play' : 'pause'} size={16} />
      {v === 0 && <span class="pp-state">Paused</span>}
    </button>
  );
}

interface Rail {
  /** The speed now (0: paused). */
  v: number;
  /** The step the rail shows as current (the last run speed while paused). */
  shown: number;
  held: boolean;
}

function speedStep(x: (typeof runSteps)[number], { v, shown, held }: Rail) {
  return (
    <button
      key={x}
      type="button"
      data-cue="silent"
      class={shown === x ? 'on' : ''}
      aria-pressed={shown === x && v !== 0}
      title={speedTitle(x)}
      onClick={() => {
        if (!phoneLayout()) {
          runAt(x);
        } else if (!held) {
          runAt(nextSpeed(shown));
        }
      }}
    >
      {speedLabel(x)}
    </button>
  );
}

function speedSteps(rail: Rail) {
  const { shown, held } = rail;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the buttons inside take the keys; the group only catches taps on its gaps
    <div
      class="k-seg speeds"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset would change the rail's markup and style
      role="group"
      aria-label="Speed"
      onClick={(e) => {
        // phone: the rail shows one step, and a tap on it or on the gap beside it steps to the next speed (the button handles its own tap)
        if (phoneLayout() && !held && !onButton(e)) {
          runAt(nextSpeed(shown));
        }
      }}
    >
      {runSteps.map((x) => speedStep(x, rail))}
    </div>
  );
}

/** The clock's controls: pause, then every speed step (a phone shows the current step only, and a tap steps it). */
export function SpeedControl(): JSX.Element {
  const v = speed.value,
    shown = v === 0 ? lastRunSpeed.value : v,
    held = holdActive.value;
  return (
    <div class={`speedctl ${v === 0 ? 'stopped' : ''}`}>
      {pauseButton(v, held)}
      {speedSteps({ v, shown, held })}
    </div>
  );
}
