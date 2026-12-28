// The last goal in the Room power window (SITE.md "The last goal"): what to do for it. After the end the card shows how much of the flat the room uses, with a bar to
// 100 % for who wants more, and it opens the player's story again.
import type { JSX } from 'preact';
import type { SnapPower } from '../sim/snapTypes';
import { openStory } from './finale/finaleState';
import { goalState, percentOf } from './goalWords';

export function GoalCard({ power }: { power: SnapPower }): JSX.Element | null {
  const { full } = power;
  if (!full) {
    return null;
  }
  const done = full.at !== null,
    title = done ? 'What you get out of this flat' : 'Get the most out of this room',
    percent = percentOf(full.part);
  return (
    <section class="rp-card rp-goal" aria-label={title}>
      <header class="rp-head">
        <h3>{title}</h3>
        {done && <span class="rp-state">{percent} %</span>}
      </header>
      {done && (
        <div class="rp-thin" aria-hidden="true">
          <i style={{ width: `${percent}%` }} />
        </div>
      )}
      <p>{goalState(power, full)}</p>
      {done && (
        <button type="button" class="k-btn" onClick={openStory}>
          Your story
        </button>
      )}
    </section>
  );
}
