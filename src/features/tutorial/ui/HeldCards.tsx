// The tutorial's cards that hold the clock (docs/UI.md "What pauses the game"): the welcome, the steps that only explain, the next lesson.

import type { ComponentChildren, JSX, RefObject } from 'preact';
import { HeldLayer, HeldTag } from '@/core/ui/kit/Held';
import { useHeldFocus } from '@/core/ui/kit/heldFocus';
import type { HeldAt } from '@/core/ui/kit/heldTypes';
import { ackStep, declineOsLesson, startTutorial, takeOsLesson } from '@/core/ui/state';
import { CardHead } from './cardParts';
import { Dialogue } from './TutorialCard';
import { Pointer } from './Pointer';
import type { StepView } from './tutorialView';

interface Held {
  /** The step, or `offer`. */
  id: string;
  title: string;
  text: string;
  /** What lets the game go on ("you press Got it"). */
  until: string;
  /** Esc, and the button that says no when there is one, else the main button. */
  close: () => void;
  head: ComponentChildren;
  /** A small line under the text. */
  note?: string | undefined;
  children: ComponentChildren;
  cardRef: RefObject<HTMLElement | null>;
}

/** A card that holds the clock: it says so first, then its text, then its button (docs/UI.md "What pauses the game"). */
function HeldCard({ id, title, text, note, until, close, head, children, cardRef }: Held) {
  useHeldFocus(cardRef, close);
  return (
    <section
      class={`held-card tut k-plate lit ${id === 'offer' ? 'dlg-popup' : ''}`}
      ref={cardRef}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role, jsx-a11y/no-noninteractive-element-to-interactive-role -- a dialog element brings its own box styles and stays shut without showModal
      role="dialog"
      aria-label={title}
      aria-describedby="held-text"
      data-step={id}
    >
      <HeldTag until={until} />
      <div class="tut-in" id="held-text">
        {head}
        <div class="ptitle">{title}</div>
        <Dialogue text={text} held />
        {note !== undefined && <p class="tut-stage">{note}</p>}
      </div>
      <div class="pactions">{children}</div>
    </section>
  );
}

/** The welcome stages the HUD (`useStagedHud`): the card says why so little of it shows. */
const STAGE_NOTE = 'Only the money, the menu and the dock are on for now. The other controls come in after this step.';

/** The welcome and the steps that only explain: the thing they speak of stays lit, and one button goes on. */
export function HeldStep({ view, at }: { view: StepView; at: HeldAt }): JSX.Element {
  const { step } = view;
  const goOn =
    step.id === 'welcome'
      ? startTutorial
      : () => {
          ackStep(step.id);
        };
  const label = step.id === 'welcome' ? 'Next' : 'Got it';
  return (
    <HeldLayer at={at} dimRef={view.dimRef}>
      {/* (a step about a readout stands right under it: a line to it would only cross the text) */}
      {at === 'dock' && <Pointer svgRef={view.svgRef} />}
      <HeldCard
        key={step.id}
        id={step.id}
        title={step.title}
        text={step.text}
        until={`you press ${label}`}
        close={goOn}
        head={<CardHead label={view.label} offscreen={false} showMe={view.showMe} skip={view.skip} />}
        cardRef={view.cardRef}
        note={step.id === 'welcome' ? STAGE_NOTE : undefined}
      >
        <button type="button" class="k-btn primary" data-cue="ui_confirm" onClick={goOn}>
          {label}
        </button>
      </HeldCard>
    </HeldLayer>
  );
}

const OFFER_TEXT =
  'With an operating system the machine stays on and runs jobs from the drive, instead of rebooting for every job. Drives, an OS and the new steps are in the shop.';

/** The next-lesson offer, in the centre: the player takes the lesson or not. Esc is "Not now". */
export function Offer({ cardRef }: { cardRef: Held['cardRef'] }): JSX.Element {
  return (
    <HeldLayer at="centre">
      <HeldCard
        id="offer"
        title="The operating system"
        text={OFFER_TEXT}
        until="you choose"
        close={declineOsLesson}
        head={
          <div class="thead">
            <span class="mute">Next lesson</span>
          </div>
        }
        cardRef={cardRef}
      >
        <button
          type="button"
          class="k-btn"
          data-cue="ui_back"
          onClick={declineOsLesson}
          title="Not now. This card will not come back."
        >
          Not now
        </button>
        <button type="button" class="k-btn primary" data-cue="ui_confirm" onClick={takeOsLesson}>
          Start the lesson
        </button>
      </HeldCard>
    </HeldLayer>
  );
}
