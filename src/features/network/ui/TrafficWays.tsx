// The two ways of the Traffic window: the router shares all clients, or the player splits the types by hand; and the suggested split of the second one.

import type { JSX } from 'preact';
import { setSharing, applySplit } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import type { Advice } from './trafficModel';

const WAYS = [
  {
    hand: false,
    icon: 'spin',
    name: 'Share everything',
    text: 'Each client goes to the next machine in turn. A machine that cannot do a job is skipped.',
  },
  {
    hand: true,
    icon: 'sliders',
    name: 'Split by hand',
    text: 'You choose the machine for each type of client.',
  },
] as const;

export function TrafficWays({ hand }: { hand: boolean }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="tr-ways" role="radiogroup" aria-label="How the clients are shared">
      {WAYS.map((w) => (
        <button
          key={w.name}
          type="button"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a card with two lines: a radio input takes no text
          role="radio"
          class={`tr-way ${w.hand === hand ? 'on' : ''}`}
          data-cue="ui_tab_switch"
          aria-checked={w.hand === hand}
          onClick={() => {
            if (w.hand !== hand) {
              setSharing(!w.hand);
            }
          }}
        >
          <Icon name={w.icon} size={20} />
          <b>{w.name}</b>
          <span>{w.text}</span>
        </button>
      ))}
    </div>
  );
}

export function SplitStrip({ advice: { text, done } }: { advice: Advice }): JSX.Element {
  return (
    <section class="tr-split" aria-label="Suggested split">
      <Icon name={done ? 'check' : 'bolt'} size={18} />
      <div>
        <b>Suggested split</b>
        <p>{text}</p>
      </div>
      {done ? (
        <span class="tr-done">In use</span>
      ) : (
        <button type="button" class="k-btn primary" data-cue="ui_click" onClick={applySplit}>
          Use it
        </button>
      )}
    </section>
  );
}
