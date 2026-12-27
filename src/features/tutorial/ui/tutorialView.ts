import type { RefObject } from 'preact';
import type { HeldAt } from '@/core/ui/kit/heldTypes';
import type { Snapshot } from '@/worker/game/game';
import type { CardStep } from './tutorialTypes';

/** What the tutorial shows now: nothing, the next-lesson offer, or the card of a step. */
export type TutorialView =
  | { kind: 'none' }
  | { kind: 'offer'; cardRef: RefObject<HTMLElement | null> }
  | {
      kind: 'step';
      svgRef: RefObject<SVGSVGElement | null>;
      cardRef: RefObject<HTMLElement | null>;
      dimRef: RefObject<HTMLDivElement | null>;
      /** Where the card stands when it holds the clock; null for a card at the side, which never does. */
      held: HeldAt | null;
      step: CardStep;
      snapshot: Snapshot;
      /** The chapter and the step number, or the end of the lesson. */
      label: string;
      /** Why the step cannot go on, or an empty line. */
      problem: string;
      tip: boolean;
      praise: string | null;
      offscreen: boolean;
      /** The card's button, on a step that has one. */
      action: { label: string; run: () => void } | null;
      /** Hides the lesson, or the second PC's guide. */
      skip: () => void;
      showMe: () => void;
    };

/** The card of a step. */
export type StepView = Extract<TutorialView, { kind: 'step' }>;
