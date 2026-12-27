// The end of the game's first version: the room is full of machines, and the flat has no more power. The card says what the player has built, and the game goes on.

import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { HeldLayer, HeldTag } from '@/core/ui/kit/Held';
import { useHeldFocus } from '@/core/ui/kit/heldFocus';
import { Icon } from '@/core/ui/kit/Icons';
import { dismissRoomFull, roomFull } from './roomFullState';
import { builtWords } from './roomFullWords';

function RoomFullCard({ built }: { built: ReturnType<typeof builtWords> }) {
  const box = useRef<HTMLDivElement>(null);
  useHeldFocus(box, dismissRoomFull);
  return (
    <div
      ref={box}
      class="held-card lvl-card k-plate lit"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
      role="dialog"
      aria-modal="true"
      aria-label="The room is full"
    >
      <HeldTag until="you press Continue" />
      <div class="lvl-hero" aria-hidden="true">
        <i class="ring r1" />
        <i class="ring r2" />
        <i class="ring r3" />
        <span class="lvl-big">
          <Icon name="bolt" size={48} />
        </span>
      </div>
      <div class="lvl-eyebrow">You did it</div>
      <div class="lvl-name-big">The room is full</div>
      <ul class="lvl-news">
        {built.map((w) => (
          <li key={w.icon}>
            <Icon name={w.icon} size={16} />
            {w.text}
          </li>
        ))}
      </ul>
      <div class="lvl-actions">
        <button type="button" class="k-btn primary" onClick={dismissRoomFull}>
          Continue
        </button>
      </div>
    </div>
  );
}

/** It holds the clock over everything, as the level-up does. */
export function RoomFullModal(): JSX.Element | null {
  const s = snapshot.value;
  return roomFull.value && s ? (
    <HeldLayer at="centre">
      <RoomFullCard built={builtWords(s, machinesView.value.machines)} />
    </HeldLayer>
  ) : null;
}
