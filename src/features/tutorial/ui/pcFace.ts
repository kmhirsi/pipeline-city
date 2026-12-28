// The buttons of the new PC's guide (secondPc.ts), and its end once clients reach that PC.

import { focusMachine, machinesView } from '@/app/machinesView';
import { takeInHand } from '@/app/placeHand';
import { ackStep, closeShop, tutorial } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
import type { MachineSummary } from '@/worker/protocol';
import * as secondPc from './secondPc';
import type { StepView } from './tutorialView';

const endGuide = (): void => {
  ackStep(secondPc.PC2_ACK);
};

/** Does it with the PC that the guide is about. */
const withPc = (run: (machine: number) => void) => (): void => {
  const { machines, inView } = machinesView.peek(),
    pc = secondPc.newPcOf(machines, inView);
  if (pc) {
    run(pc.id);
  }
};

const GUIDE_ACTION: Record<NonNullable<secondPc.PcGuide['act']>, NonNullable<StepView['action']>> = {
  place: {
    label: 'Place it',
    run: withPc((machine) => {
      closeShop();
      takeInHand({ machine });
    }),
  },
  show: { label: 'Go to it', run: withPc(focusMachine) },
  ports: { label: 'Open the port table', run: openPorts },
};

export function pcFace(guide: secondPc.PcGuide): Pick<StepView, 'label' | 'problem' | 'action' | 'skip'> {
  const { label, problem, act } = guide;
  return { label, problem, action: act === null ? null : GUIDE_ACTION[act], skip: endGuide };
}

/** Once clients reach a new PC the guide is over for good: a cable that the player pulls out later does not bring it back. */
export function endPcGuide(machines: readonly MachineSummary[]): void {
  if (secondPc.pcServes(machines) && !tutorial.peek().acks.includes(secondPc.PC2_ACK)) {
    endGuide();
  }
}
