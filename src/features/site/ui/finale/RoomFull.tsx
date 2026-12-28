// The end of the game's first version: the room is full of machines, and the flat has no more power. The camera pulls back over the room, then the card tells the
// player's own story, and the game goes on (`finaleState.ts`).

import type { JSX } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { finale } from '@/app/finale';
import { snapshot } from '@/app/store';
import { HeldLayer, HeldTag } from '@/core/ui/kit/Held';
import { useHeldFocus } from '@/core/ui/kit/heldFocus';
import { Icon } from '@/core/ui/kit/Icons';
import { endFinale, showCard } from './finaleState';
import { tell } from './told';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the ending
import './finale.css';

type Shown = NonNullable<typeof snapshot.value>;

/** The room alone, with the machines at work: no panel over it. A key or a press goes on to the card. */
function PullBack({ s }: { s: Shown }): JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/u.test(e.key)) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation(); // (no panel opens behind the picture)
      if (!e.repeat && ['Enter', ' ', 'Escape'].includes(e.key)) {
        showCard();
      }
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => {
      globalThis.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the keys are above, for the whole page
    <div class="finale" onClick={showCard}>
      <p class="fin-line">
        <b>The room is full</b>
        <span>{Math.round(s.site.power.full?.meanW ?? 0).toLocaleString('en-US')} W, day and night</span>
      </p>
      <small class="fin-skip">Press Space to go on</small>
    </div>
  );
}

function StoryCard(): JSX.Element {
  const box = useRef<HTMLDivElement>(null),
    told = useMemo(tell, []);
  useHeldFocus(box, endFinale);
  return (
    <div
      ref={box}
      class="held-card lvl-card fin-card k-plate lit"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
      role="dialog"
      aria-modal="true"
      aria-label="The room is full"
    >
      <HeldTag until="you press Keep playing" />
      <div class="lvl-eyebrow">You did it</div>
      <div class="lvl-name-big">The room is full</div>
      <p class="fin-built">{told.built}</p>
      <dl class="fin-story">
        {told.facts.map((f) => (
          <div key={f.id}>
            <Icon name={f.icon} size={20} />
            <dt>{f.name}</dt>
            <dd>
              <b>{f.value}</b>
              <span>{f.more}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p class="fin-next">Your clients still come, and the shop stays open.</p>
      <div class="lvl-actions">
        <button type="button" class="k-btn primary" onClick={endFinale}>
          Keep playing
        </button>
      </div>
    </div>
  );
}

/** The ending, over everything. */
export function RoomFullModal(): JSX.Element | null {
  const s = snapshot.value;
  if (!s || finale.value === null) {
    return null;
  }
  return finale.value === 'show' ? (
    <PullBack s={s} />
  ) : (
    <HeldLayer at="side">
      <StoryCard />
    </HeldLayer>
  );
}
