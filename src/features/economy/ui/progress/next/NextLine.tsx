// The line under the level bar: the next thing to do, why, and one press to get there.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { gameMenuOpen, holdActive, tutorial } from '@/core/ui/state';
import { Icon } from '@/core/ui/kit/Icons';
import { CordsNote } from '@/features/room/ui/place/CordsNote';
import { shownGuide, shownOffer, shownStep } from '@/features/tutorial/ui/shownStep';
import { WholeNews } from '../../whole/WholeNews';
import { goNext } from './nextGo';
import { nextNow } from './nextNow';

/** A lesson or a guide says what to do next by itself, and a message that holds the clock comes first. */
function silent(): boolean {
  const s = snapshot.value,
    st = tutorial.value;
  return (
    s === null ||
    holdActive.value ||
    gameMenuOpen.value ||
    shownStep(s, st) !== null ||
    shownOffer(s, st) ||
    shownGuide(s, st) !== null
  );
}

/** The next step; over it, the cords of a PC that has just come to a place. */
export const NextLine = (): JSX.Element => (
  <>
    <WholeNews />
    <CordsNote />
    <Step />
  </>
);

function Step(): JSX.Element | null {
  const step = nextNow.value;
  if (step === null || silent()) {
    return null;
  }
  const { need, why, go, urgent } = step;
  return (
    <button
      type="button"
      class={`next-line k-plate ${urgent ? 'bad' : ''}`}
      data-cue="ui_click"
      aria-label={`Next: ${need}. ${why}`}
      title={`${need}: ${why}`}
      onClick={() => {
        goNext(go);
      }}
    >
      <span class="hs-lab">{urgent ? 'Now' : 'Next'}</span>
      <b>{need}</b>
      <span class="nl-why">{why}</span>
      <Icon name="next" size={13} class="nl-go" />
    </button>
  );
}
