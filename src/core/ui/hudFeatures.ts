// What the HUD bar and the Paused screen need from features: the one place that imports it.

import { shownStep } from '../../features/tutorial/ui/shownStep';
import type { PausedFeatures } from './panels/Paused';
import { tutorial } from './state';

/** What the Paused screen needs from a feature (it imports none itself). */
export const PAUSED_FEATURES: PausedFeatures = {
  tutorialOn: (s) => shownStep(s, tutorial.value) !== null,
};
