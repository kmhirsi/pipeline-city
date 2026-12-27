// The buttons of the second PC's guide (secondPc.ts), and its end once clients reach PC 2.

import { focusMachine, machinesView } from '@/app/machinesView';
import { ackStep, tutorial } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
import type { MachineSummary } from '@/worker/protocol';
import * as secondPc from './secondPc';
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

export function pcFace(guide: secondPc.PcGuide): Pick<StepView, 'label' | 'problem' | 'action' | 'skip'> {
  const { label, problem, act } = guide;
  return { label, problem, action: act === null ? null : GUIDE_ACTION[act], skip: endGuide };
}

/** Once clients reach PC 2 the guide is over for good: a cable that the player pulls out later does not bring it back. */
export function endPcGuide(machines: readonly MachineSummary[]): void {
  if (secondPc.pcServes(machines) && !tutorial.peek().acks.includes(secondPc.PC2_ACK)) {
    endGuide();
  }
}
