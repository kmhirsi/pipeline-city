import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { HeldLayer, HeldTag } from '@/core/ui/kit/Held';
import { useHeldFocus } from '@/core/ui/kit/heldFocus';
import { dismissLevelUp, levelUp, openMilestones } from '@/core/ui/state';
import type * as levelUi from './levelui';
import { UnlockChip } from './UnlockChip';

/** What the new level unlocks, popping in one item after the other. */
function NewUnlocks({ items }: { items: readonly levelUi.MilestoneUnlock[] }) {
  return (
    <>
      <div class="eyebrow mute lvl-unl">Now unlocked</div>
      <div class="lvl-unlocks">
        {items.map((u, i) => (
          <span class="lvl-pop" key={u.id} style={{ animationDelay: `calc(var(--d-long) + ${i} * var(--d-fast))` }}>
            <UnlockChip u={u} />
          </span>
        ))}
      </div>
    </>
  );
}

/**
 * The level-up card: the new level swells in, then what it unlocks pops in one item after the other. Continue has the focus, so Enter, Space
 * and Esc go on.
 */
function LevelUpCard({ up }: { up: levelUi.Celebration }) {
  const box = useRef<HTMLDivElement>(null);
  useHeldFocus(box, dismissLevelUp);
  return (
    <div
      ref={box}
      class="held-card lvl-card k-plate lit"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
      role="dialog"
      aria-modal="true"
      aria-label={`Level ${up.level}: ${up.name}`}
    >
      <HeldTag until="you press Continue" />
      <div class="lvl-hero" aria-hidden="true">
        <i class="ring r1" />
        <i class="ring r2" />
        <i class="ring r3" />
        <span class="lvl-big">{up.level}</span>
      </div>
      <div class="lvl-eyebrow">Level up</div>
      <div class="lvl-name-big">{up.name}</div>
      {up.unlocked.length > 0 && <NewUnlocks items={up.unlocked} />}
      <div class="lvl-actions">
        <button
          type="button"
          class="k-btn"
          onClick={() => {
            openMilestones(up.level);
            dismissLevelUp();
          }}
        >
          All levels
        </button>
        <button type="button" class="k-btn primary" onClick={dismissLevelUp}>
          Continue
        </button>
      </div>
    </div>
  );
}

/** The level-up holds the clock over everything until the player goes on, whatever else is on the screen. */
export function LevelUpModal(): JSX.Element | null {
  const up = levelUp.value;
  return up ? (
    <HeldLayer at="centre">
      <LevelUpCard key={up.level} up={up} />
    </HeldLayer>
  ) : null;
}
