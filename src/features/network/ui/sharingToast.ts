// The router begins to share the clients once a second machine is on the network (`sim/sharing.ts`): a toast says so, with the way to the Traffic window (`hintWay.ts`).
// That file loads this one.
import { effect } from '@preact/signals';
import { snapshot } from '@/app/store';
import type { Hint } from '@/core/ui/logicHints';
import { tellTrouble } from '@/core/ui/toastState';
import type { Sharing } from '../sim/sharing';

export const SHARING_HINT: Hint = {
  id: 'sharing',
  text: 'Your router now shares the clients between your machines. There is nothing to set.',
  good: true,
};

/** Did the sharing begin by itself between two looks at one game? */
const began = (before: Sharing | null, now: Sharing | null): boolean => before === 'wait' && now === 'on';

/** The sharing at the last snapshot, and its tick: a tick that goes back is another game. */
let before: { mode: Sharing | null; tick: number } | null = null;

effect(() => {
  const s = snapshot.value,
    mode = s?.sharing?.mode ?? null;
  if (s && before && s.baseTick >= before.tick && began(before.mode, mode)) {
    tellTrouble(SHARING_HINT);
  }
  before = s && { mode, tick: s.baseTick };
});
