// The alerts the game shows. While the tutorial has the first PC built, the parts and cables it has not come to yet are no trouble: the list names the next one
// alone, and none has a mark (the tutorial's own pointer shows where it goes).
import { tutorial } from '@/core/ui/tutorialState';
import { currentStep } from '@/features/tutorial/ui/tutorial';
import type { Snapshot } from '@/worker/game/game';
import { firstStepOnly, machineAlerts } from '../../sim/alerts/alerts';
import type { Alert } from '../../sim/alerts/types';

/** The tutorial's first card, or its chapter that builds the PC. */
function building(s: Snapshot): boolean {
  const step = currentStep(s, tutorial.value);
  return step !== null && (step.id === 'welcome' || step.chapter === 'Build');
}

export function gameAlerts(s: Snapshot): { list: readonly Alert[]; marks: readonly Alert[] } {
  const all = machineAlerts(s);
  return building(s)
    ? { list: firstStepOnly(all), marks: all.filter((a) => !a.unfinished) }
    : { list: all, marks: all };
}
