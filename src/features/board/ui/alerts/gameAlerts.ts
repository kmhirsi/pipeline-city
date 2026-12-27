// The alerts the game shows. While the tutorial has the first PC built, the parts and cables it has not come to yet are no trouble: the list names the next one
// alone, and none has a mark (the tutorial's own pointer shows where it goes).
import { tutorial } from '@/core/ui/tutorialState';
import { shownGuide, shownStep } from '@/features/tutorial/ui/shownStep';
import type { Snapshot } from '@/worker/game/game';
import { firstStepOnly, machineAlerts } from '../../sim/alerts/alerts';
import type { Alert } from '../../sim/alerts/types';

/** The tutorial's first card, its chapter that builds the PC, or the guide's card that builds the second one. */
function building(s: Snapshot): boolean {
  const step = shownStep(s, tutorial.value) ?? shownGuide(s, tutorial.value)?.step;
  return step !== undefined && (step.id === 'welcome' || step.id === 'pc2build' || step.chapter === 'Build');
}

export function gameAlerts(s: Snapshot): { list: readonly Alert[]; marks: readonly Alert[] } {
  const all = machineAlerts(s);
  return building(s)
    ? { list: firstStepOnly(all), marks: all.filter((a) => !a.unfinished) }
    : { list: all, marks: all };
}
