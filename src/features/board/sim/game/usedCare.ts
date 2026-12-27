// Game feature: the second-hand parts of a machine wear while it is on (`usedParts.ts`, docs/BRAND_CHOICE.md "tsugi").

import type { Game } from '@/worker/game/game';
import { deviceSpec } from '../parts';
import { wearDown } from '../usedParts';

/** One more tick with power. Nothing wears in the sandbox: it has no time to save and no money to spend. */
export function wearUsed(g: Game): void {
  if (g.sandbox) {
    return;
  }
  for (const d of g.board.devices) {
    if (d.burnt !== true && wearDown(d)) {
      g.note('fault', `the ${deviceSpec(d).name} is worn out: it runs at half speed`);
    }
  }
}
