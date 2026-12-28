// The side effects of the tutorial card: the "done" pill, the stuck tip, the highlight and the inventory, the staged
// HUD and the pause (see useTutorialCard.ts).

import { effect } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { guideLine, highlight } from '@/app/interaction';
import { ackStep, inventoryOpen, milestones, pauseForTutorialPopup, startTutorial } from '@/core/ui/state';
import type * as interaction from '@/app/interaction';
import type { CardStep } from './tutorialTypes';

const PRAISE_MS = 2600;
const TIP_AFTER_MS = 22_000;

/** A quiet "done" pill when a step is finished, so progress is felt. */
export function usePraise(card: {
  step: CardStep | null;
  modal: boolean;
  welcome: boolean;
  holdForLevelUp: boolean;
}): string | null {
  const { step, modal, welcome, holdForLevelUp } = card;
  const [praise, setPraise] = useState<string | null>(null);
  const prevStepRef = useRef<{ id: string; title: string } | null>(null);
  const stepId = step?.id ?? null;
  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step && !modal && !welcome ? { id: step.id, title: step.title } : null;
    const passed = prev && stepId !== null && prev.id !== stepId && !holdForLevelUp && step?.ack !== true ? prev : null;
    setPraise(passed?.title ?? null);
    const t = passed
      ? setTimeout(() => {
          setPraise(null);
        }, PRAISE_MS)
      : undefined;
    return () => {
      clearTimeout(t);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new step or the popup restarts the pill, with the values of that render
  }, [stepId, modal]);
  return praise;
}

/** A plain tip when someone has been stuck a while on a drag step. */
export function useTip(card: {
  stepId: string | null;
  isDragStep: boolean;
  cardActive: boolean;
  drag: interaction.Dragging | null;
}): boolean {
  const { stepId, isDragStep, cardActive, drag } = card;
  const [tip, setTip] = useState(false);
  useEffect(() => {
    setTip(false);
    const t =
      isDragStep && cardActive
        ? setTimeout(() => {
            setTip(true);
          }, TIP_AFTER_MS)
        : undefined;
    return () => {
      clearTimeout(t);
    };
  }, [stepId, isDragStep, cardActive, drag]);
  return tip;
}

/** Writes the step's targets to `highlight` and opens or tucks away the inventory. */
export function useHighlight(targets: string[], modal: boolean, drag: interaction.Dragging | null): void {
  const key = targets.join('|');
  useEffect(() => {
    highlight.value = modal ? [] : targets;
    if (!modal && targets.some((t) => t.startsWith('inv:'))) {
      inventoryOpen.value = true;
    }
    // The shelf only takes room when the step does not use it (a dragged part keeps it mounted): tuck it away, the player can reopen it.
    else if (!modal && !drag) {
      inventoryOpen.value = false;
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `targets` is derived from `key`: re-run only when the ids change
  }, [key, modal]);
  useEffect(
    () => () => {
      highlight.value = [];
    },
    [],
  );
}

/** Keeps the step's one line in `guideLine`. */
export function useGuideLine(line: string): void {
  useEffect(() => {
    guideLine.value = line;
    return () => {
      guideLine.value = '';
    };
  }, [line]);
}

/** How long (ms) the first pay is seen before its card holds the clock. */
const PAY_MS = 2500;

/** The first key has just paid: its card waits, for it would lie over the money that flies up and the result on the monitor. */
export function useSeesPay(step: CardStep | null): boolean {
  const stepId = step?.id ?? null;
  const [from, setFrom] = useState(stepId),
    sees = from === 'watch' && stepId === 'money';
  useEffect(() => {
    const t = setTimeout(
      () => {
        setFrom(stepId);
      },
      sees ? PAY_MS : 0,
    );
    return () => {
      clearTimeout(t);
    };
  }, [sees, stepId]);
  return sees;
}

/** Step 1 stages the HUD: only the money, the menu and the dock show until the step is done (explained on the card). */
export function useStagedHud(welcomeNow: boolean): void {
  useEffect(() => {
    const hud = welcomeNow ? document.querySelector('#hud') : null;
    hud?.classList.add('staged');
    return () => hud?.classList.remove('staged');
  }, [welcomeNow]);
}

/** Calls `answer` when `isOpen` turns true while `on`. What was open before is no answer. */
function useOpened(on: boolean, isOpen: () => boolean, answer: () => void): void {
  useEffect(() => {
    let was = true;
    const stop = on
      ? effect(() => {
          const open = isOpen();
          if (open && !was) {
            answer();
          }
          was = open;
        })
      : null;
    return () => {
      stop?.();
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `isOpen` and `answer` are fixed by the caller: only a new step watches again
  }, [on]);
}

/**
 * What a card that holds the clock speaks of stays lit, and the player may press it: Parts on the welcome, the level on the level step. That is
 * an answer to the card, as its button is: else the card would stay up over what they opened, and the clock would stay held.
 */
export function useAnswerByPress(stepId: string | null): void {
  useOpened(stepId === 'welcome', () => inventoryOpen.value, startTutorial);
  useOpened(
    stepId === 'level',
    () => milestones.value !== null,
    () => {
      ackStep('level');
    },
  );
}

/** A tutorial popup holds the game, like the level-up. */
export function usePopupPause(hold: boolean): void {
  useEffect(() => {
    pauseForTutorialPopup(hold);
  }, [hold]);
  useEffect(
    () => () => {
      pauseForTutorialPopup(false);
    },
    [],
  );
}
