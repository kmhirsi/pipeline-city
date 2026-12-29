// "Find it in the shop": the way to the part that a machine lacks.

import type { JSX } from 'preact';
import { goTo } from '@/features/jobs/ui/window/goTo';
import type { PickerKind } from './pickerTypes';

/** `before` runs first: it shuts the window that the link stands in. */
export function ShopLink({
  kind,
  machine,
  before,
}: {
  kind: PickerKind;
  machine: number;
  before?: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      class="k-link"
      data-cue="ui_click"
      onClick={() => {
        before?.();
        goTo({ goal: { to: 'shop', kind }, machine });
      }}
    >
      Find it in the shop
    </button>
  );
}
