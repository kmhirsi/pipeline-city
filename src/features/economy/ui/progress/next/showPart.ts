// The part that a button to the shop opens at, for the screens that send the player there (docs/UI.md "The next step"). Pure.
import type { Snapshot } from '@/worker/protocol';
import { partUp } from '../../shop/choice/nextPart';
import type { LadderStep, PickerKind } from '../../shop/pickerTypes';
import { helpFor } from './partNext';

/** Whether the player can have a better part of this kind now, for the machine in view. */
export const canHave = (s: Snapshot, kind: PickerKind): boolean => helpFor(s, kind) !== null;

/** The part that he can have now, else the next one that his level lets in, else the end of the ladder. */
export function showPart(s: Snapshot, kind: PickerKind): LadderStep | undefined {
  const { part, open, last } = partUp(s, kind);
  return helpFor(s, kind)?.part ?? (open ? part : last);
}
