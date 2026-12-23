// What the HUD bar and the Paused screen need from features: the one place that imports it.

import { currentStep } from '../../features/tutorial/ui/tutorial';
import type { PausedFeatures } from './panels/Paused';
import { tutorial } from './state';

/** What the Paused screen needs from a feature (it imports none itself). */
export const PAUSED_FEATURES: PausedFeatures = {
  tutorialOn: (s) => currentStep(s, tutorial.value) !== null,
};
