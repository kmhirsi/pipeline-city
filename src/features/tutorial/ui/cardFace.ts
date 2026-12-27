// What the tutorial's card says and does around its text: the label, the problem line, the buttons. And the end of the second PC's guide.

import { effect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { focusMachine, machinesView } from '@/app/machinesView';
import { ackStep, finishTutorial, skipTutorial, tutorial } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
import type { Snapshot } from '@/worker/protocol';
import * as secondPc from './secondPc';
import { stepCount, stepProblem } from './tutorial';
import type { CardStep } from './tutorialTypes';
import type { StepView } from './tutorialView';

const endGuide = (): void => {
  ackStep(secondPc.PC2_ACK);
};

const GUIDE_ACTION: Record<'show' | 'ports', NonNullable<StepView['action']>> = {
  show: {
    label: 'Go to PC 2',
    run: () => {
      const pc = secondPc.secondOf(machinesView.peek().machines);
      if (pc) {
        focusMachine(pc.id);
      }
    },
  },
  ports: { label: 'Open the port table', run: openPorts },
};

const GOT_IT = { label: 'Got it', run: finishTutorial };

type Face = Pick<StepView, 'label' | 'problem' | 'action' | 'skip'>;

export function cardFace(s: Snapshot, step: CardStep, guide: secondPc.PcGuide | null): Face {
  if (guide !== null) {
    const { label, problem, act } = guide;
    return { label, problem, action: act === null ? null : GUIDE_ACTION[act], skip: endGuide };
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

/** Once clients reach PC 2 the guide is over for good: a cable that the player pulls out later does not bring it back. */
export function useGuideEnds(): void {
  useEffect(
    () =>
      effect(() => {
        if (secondPc.pcServes(machinesView.value.machines) && !tutorial.peek().acks.includes(secondPc.PC2_ACK)) {
          endGuide();
        }
      }),
    [],
  );
}
