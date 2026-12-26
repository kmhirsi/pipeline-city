// The step of the View ladder the camera is at now (`viewStep.ts` has the rule). The ladder and the Status overlay read it.
import { computed } from '@preact/signals';
import { viewInset } from '@/app/hover';
import { cameraRev } from '@/app/interaction';
import { anchorOf, atRoom } from '../render/board';
import { stepAt } from './viewStep';

type Step = ReturnType<typeof stepAt>;

/**
 * The step the camera is at now: the world's room flag, then how large the board is on screen (`viewStep.ts`). Null before the 3D world answers,
 * and while the board is out of sight (the player looks at another part of the room).
 */
function stepNow(): Step | null {
  const b = anchorOf('board');
  const inset = viewInset.value;
  const w = globalThis.innerWidth - inset.left - inset.right;
  const h = globalThis.innerHeight - inset.top - inset.bottom;
  if (b?.visible !== true || !(w > 0) || !(h > 0)) {
    return null;
  }
  return stepAt(Math.max(b.w / w, b.h / h), atRoom());
}

/** (a computed: the camera moves every frame of a flight, and what reads it draws again only when the step changes) */
export const viewStep = computed<Step | null>(() => {
  // oxlint-disable-next-line typescript/no-unused-expressions -- read to subscribe: the step is measured again when the camera moves
  cameraRev.value;
  return stepNow();
});
