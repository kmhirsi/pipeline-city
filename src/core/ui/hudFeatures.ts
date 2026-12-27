// What the Paused screen needs from features.

import type { PausedFeatures } from './panels/Paused';
import { tutorialStepActive } from './tutorialState';

/** What the Paused screen needs from a feature (it imports none itself). */
export const PAUSED_FEATURES: PausedFeatures = {
  tutorialOn: tutorialStepActive,
};
