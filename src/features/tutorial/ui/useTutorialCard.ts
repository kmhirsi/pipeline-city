import { useRef } from 'preact/hooks';
import { dragging } from '@/app/interaction';
import { snapshot } from '@/app/store';
import { levelUp, menuFamily, tutorial } from '@/core/ui/state';
import { currentStep, offerNextLesson, stepCount, stepProblem } from './tutorial';
import { useAnswerByPress, useHighlight, usePopupPause, usePraise, useStagedHud, useTip } from './useCardEffects';
import { heldAt } from './heldAt';
import { useGuidance } from './useGuidance';
import type { StepView, TutorialView } from './tutorialView';

const HIDDEN: TutorialView = { kind: 'none' };

/** The words of the card that come from the step: its label and its problem line. */
function stepWords(s: StepView['snapshot'], step: StepView['step']): { label: string; problem: string } {
  const { n, total, chapter } = stepCount(step);
  return {
    label: chapter === null ? 'Workshop open' : `${chapter} ${n}/${total}`,
    problem: (step.id === 'done' ? null : stepProblem(s, step)) ?? '',
  };
}

/** Reads the signals the card depends on. */
function readCard() {
  const s = snapshot.value;
  const st = tutorial.value;
  const step = s ? currentStep(s, st) : null;
  const drag = dragging.value;
  // A level-up popup is read first: the tutorial waits behind it (and types its text afresh afterwards).
  const holdForLevelUp = Boolean(levelUp.value);
  const targets = step && s && !holdForLevelUp ? step.targets(s, drag) : [];
  const offer = s !== null && !step && offerNextLesson(s, st);
  const held = step ? heldAt(step, targets) : null;
  // A card that holds the clock waits behind the menu too (the menu holds it meanwhile): nothing may cover the reason of a pause.
  const waits = holdForLevelUp || (menuFamily.value && (offer || held !== null));
  return { s, step, drag, holdForLevelUp, waits, targets, offer, held, welcome: step?.id === 'welcome' };
}

/** The state and the side effects of the tutorial card. */
export function useTutorialCard(): TutorialView {
  const { s, step, drag, holdForLevelUp, waits, targets, offer, held, welcome } = readCard();
  const cardActive = Boolean(s) && Boolean(step) && !offer;
  const cardRef = useRef<HTMLElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const praise = usePraise({ step, modal: offer, welcome, holdForLevelUp });
  const isDragStep = targets.some((t) => t.startsWith('inv:') || t.startsWith('key:'));
  const tip = useTip({ stepId: step?.id ?? null, isDragStep, cardActive, drag });
  useHighlight(targets, offer, drag);
  const { offscreen, showMe } = useGuidance({ active: cardActive, targets, cardRef, dimRef, svgRef });
  // The welcome (step 1) guides too: its lead runs from "Next" to the inventory button.
  useStagedHud(Boolean(s) && welcome && !holdForLevelUp);
  useAnswerByPress(s && !waits ? (step?.id ?? null) : null);
  // The welcome and the explain-only steps hold the game as well: the player reads at their own pace.
  usePopupPause((offer || held !== null) && Boolean(s));
  if (waits || !s) {
    return HIDDEN;
  }
  if (offer) {
    return { kind: 'offer', cardRef };
  }
  if (!step) {
    return HIDDEN;
  }
  return {
    kind: 'step',
    svgRef,
    cardRef,
    dimRef,
    held,
    step,
    snapshot: s,
    ...stepWords(s, step),
    tip,
    praise,
    offscreen,
    showMe,
  };
}
