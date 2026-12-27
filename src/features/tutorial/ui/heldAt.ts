import type { HeldAt } from '@/core/ui/kit/heldTypes';
import type { CardStep } from './tutorialTypes';

/**
 * Where a step that holds the clock stands, or null when it does not hold it: the welcome over the dock (its Parts button stays lit), an
 * explain-only step under the readout it speaks of.
 */
export function heldAt(step: CardStep, targets: readonly string[]): HeldAt | null {
  if (step.id === 'welcome') {
    return 'dock';
  }
  if (step.ack !== true) {
    return null;
  }
  return targets.includes('hud:level') ? 'level' : 'stats';
}
