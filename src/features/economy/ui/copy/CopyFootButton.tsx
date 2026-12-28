// The way to the copy window, in the foot of the Machine drawer. Nothing shows while there is nothing to copy (`canCopy`).
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { copyOpen } from '@/core/ui/state';
import { canCopy, copyTitle } from './copyView';

/** `before` runs first: on a phone the drawer would lie over the window. */
export function CopyFootButton({ before }: { before: () => void }): JSX.Element | null {
  return canCopy.value ? (
    <button
      type="button"
      class="k-btn"
      data-cue="ui_click"
      title={`${copyTitle.value}: its parts and the price`}
      onClick={() => {
        before();
        copyOpen.value = true;
      }}
    >
      <Icon name="copy" size={15} />
      Copy
    </button>
  ) : null;
}
