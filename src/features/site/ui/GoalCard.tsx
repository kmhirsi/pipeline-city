// The last goal in the Room power window: how far the room is from full, and what is missing (SITE.md "The room is full"). After the end it opens the player's story again.
import type { JSX } from 'preact';
import type { SnapPower } from '../sim/snapTypes';
import { openStory } from './finale/finaleState';
import { goalState } from './goalWords';
import { fmtWatts } from './roomWords';

export function GoalCard({ power }: { power: SnapPower }): JSX.Element | null {
  const { full } = power;
  if (!full) {
    return null;
  }
  const done = full.at !== null,
    part = done ? 1 : Math.min(1, full.meanW / full.goalW);
  return (
    <section class="rp-card rp-goal" aria-label="A full room">
      <header class="rp-head">
        <h3>A full room</h3>
        <span class="rp-state">{done ? 'Reached' : `${fmtWatts(full.meanW)} of ${fmtWatts(full.goalW)}`}</span>
      </header>
      <div class="rp-thin" aria-hidden="true">
        <i style={{ width: `${part * 100}%` }} />
      </div>
      <p>{goalState(power, full)}</p>
      {done && (
        <button type="button" class="k-btn" onClick={openStory}>
          Your story
        </button>
      )}
    </section>
  );
}
