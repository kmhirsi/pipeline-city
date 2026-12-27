// What the tutorial's card says and does around its text: the label, the problem line, the buttons. And the end of the guides (pcFace.ts, rackFace.ts).

import { effect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { finishTutorial, skipTutorial } from '@/core/ui/state';
import { endPcGuide, pcFace } from './pcFace';
import { endRackBuild, rackFace } from './rackFace';
import type { shownGuide } from './shownStep';
import { stepCount, stepProblem } from './tutorial';
import type { StepView } from './tutorialView';

const GOT_IT = { label: 'Got it', run: finishTutorial };

type Face = Pick<StepView, 'label' | 'problem' | 'action' | 'skip'>;

export function cardFace(s: StepView['snapshot'], step: StepView['step'], guide: ReturnType<typeof shownGuide>): Face {
  if (guide !== null) {
    return 'topic' in guide ? rackFace(guide) : pcFace(guide);
  }
  const { n, total, chapter } = stepCount(step);
  const last = step.id === 'done';
  return {
    label: chapter === null ? 'Workshop open' : `${chapter} ${n}/${total}`,
    problem: (last ? null : stepProblem(s, step)) ?? '',
    action: last ? GOT_IT : null,
    skip: skipTutorial,
  };
}

/** The guides end by themselves, for good, once the player has done what they are about. */
export function useGuideEnds(): void {
  useEffect(
    () =>
      effect(() => {
        const { machines } = machinesView.value;
        endPcGuide(machines);
        endRackBuild(machines);
      }),
    [],
  );
}
