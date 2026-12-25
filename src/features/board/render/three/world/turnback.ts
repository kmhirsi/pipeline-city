// A second action while a part moves in the game (`partplay.ts`): the part does not jump. A way out that is undone turns back where it is, and what
// had left comes in again; a part that is taken out as it goes in turns back too.
import type { Object3D } from 'three';
import { endMotion, partObject, turnBack } from '../partmotion';
import type * as partmotionTypes from '../partmotion';
import type * as changeTypes from './change';
import type * as phasesTypes from './phases';

type PartAnim = partmotionTypes.PartAnim;
type Step = phasesTypes.Step;

/** A motion that is over: what a step gives that only puts something back. */
const over = (a: PartAnim): PartAnim => ({
  objs: [],
  kind: a.kind,
  dir: 'in',
  t: 0,
  latches: [],
  done: (): void => undefined,
  held: () => false,
});

/** What had left comes in again: a part from the far end of its way; a cable in the hand hangs again at once. */
const comesIn =
  (a: PartAnim): Step =>
  () => {
    endMotion(a, true);
    return a.again?.('in') ?? over(a);
  };

/** The way out is undone: the motions that play turn back where they are, then what had left comes in, the last one first. */
export function undone(anims: readonly PartAnim[], left: readonly PartAnim[]): { anims: PartAnim[]; queue: Step[] } {
  const back: PartAnim[] = [];
  for (const a of anims) {
    if (a.again) {
      turnBack(a);
      back.push(a);
    } else {
      endMotion(a, true);
    }
  }
  return { anims: back, queue: left.toReversed().map((a) => comesIn(a)) };
}

/** The part on its way in that a change takes out again, and nothing more: it turns back where it is. Null for any other change. */
export function turnsOut(
  anims: readonly PartAnim[],
  root: Object3D,
  { gone, came, aside = [] }: changeTypes.Change,
): PartAnim | null {
  const [a] = anims,
    [d] = gone;
  if (!a?.again || !d || anims.length !== 1 || gone.length !== 1 || came.length + aside.length > 0 || a.dir !== 'in') {
    return null;
  }
  const o = partObject(root, d.id, d.kind);
  return a.objs.length === 1 && a.objs[0]?.o === o ? a : null;
}
