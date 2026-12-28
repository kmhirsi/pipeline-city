import { useRef } from 'preact/hooks';
import { dragging } from '@/app/interaction';
import { snapshot } from '@/app/store';
import { levelUp, menuFamily, tutorial } from '@/core/ui/state';
import { shownGuide, shownOffer, shownStep } from './shownStep';
import { cardFace, useGuideEnds } from './cardFace';
import {
  useAnswerByPress,
  useGuideLine,
  useHighlight,
  usePopupPause,
  usePraise,
  useSeesPay,
  useStagedHud,
  useTip,
} from './useCardEffects';
import { heldAt } from './heldAt';
import { useGuidance } from './useGuidance';
import type { TutorialView } from './tutorialView';

const HIDDEN: TutorialView = { kind: 'none' };

/** Reads the signals the card depends on. */
function readCard() {
  const s = snapshot.value;
  const st = tutorial.value;
  const lesson = s ? shownStep(s, st) : null;
  const offer = s !== null && shownOffer(s, st);
  const guide = s ? shownGuide(s, st) : null;
  const step = lesson ?? guide?.step ?? null;
  const drag = dragging.value;
  // A level-up popup is read first: the tutorial waits behind it (and types its text afresh afterwards).
  const holdForLevelUp = Boolean(levelUp.value);
  const targets = step && s && !holdForLevelUp ? step.targets(s, drag) : [];
  const held = step ? heldAt(step, targets) : null;
  // A card that holds the clock waits behind the menu too (the menu holds it meanwhile): nothing may cover the reason of a pause.
  const waits = holdForLevelUp || (menuFamily.value && (offer || held !== null));
  const active = Boolean(s) && Boolean(step) && !offer,
    popup = Boolean(s) && (offer || held !== null);
  const welcome = step?.id === 'welcome';
  return { s, step, guide, drag, holdForLevelUp, waits, targets, offer, held, active, popup, welcome };
}

/** The state and the side effects of the tutorial card. */
export function useTutorialCard(): TutorialView {
  const { s, step, guide, drag, holdForLevelUp, waits, targets, offer, held, active, popup, welcome } = readCard();
  const seesPay = useSeesPay(step);
  const cardActive = active && !seesPay;
  const cardRef = useRef<HTMLElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const praise = usePraise({ step, modal: offer, welcome, holdForLevelUp });
  const isDragStep = targets.some((t) => t.startsWith('inv:') || t.startsWith('key:'));
  const tip = useTip({ stepId: step?.id ?? null, isDragStep, cardActive, drag });
  useHighlight(targets, offer, drag);
  useGuideLine(cardActive ? (step?.todo ?? '') : '');
  const { offscreen, showMe } = useGuidance({ active: cardActive, targets, cardRef, dimRef, svgRef });
  // The welcome (step 1) guides too: its lead runs from "Next" to the inventory button.
  useStagedHud(Boolean(s) && welcome && !holdForLevelUp);
  useAnswerByPress(s && !waits ? (step?.id ?? null) : null);
  // The welcome and the explain-only steps hold the game as well: the player reads at their own pace.
  useGuideEnds();
  usePopupPause(popup && !seesPay);
  if (waits || seesPay || !s) {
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
    ...cardFace(s, step, guide),
    tip,
    praise,
    offscreen,
    showMe,
  };
}
