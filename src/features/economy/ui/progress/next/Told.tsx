// What a press on the button of the next step has done, with Undo.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { inView } from '@/app/machinesView';
import { lastError } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { done, takeBack } from './nextGo';
import type * as nextGo from './nextGo';

/** How long the line says it (ms). */
const DONE_MS = 8000;

export function Told({ what }: { what: nextGo.Done }): JSX.Element {
  const error = lastError.value;
  useEffect(() => {
    // (the sim refused it: its own note says why)
    if (error !== null) {
      done.value = null;
    }
  }, [error]);
  useEffect(() => {
    const t = setTimeout(() => {
      done.value = null;
    }, DONE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [what]);
  return (
    <div
      class="next-line k-plate good"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="check" size={18} />
      <p class="nl-say">
        <b>{what.text}</b>
      </p>
      {what.undo && (
        <button
          type="button"
          class="k-btn sm"
          data-cue="ui_back"
          onClick={() => {
            takeBack(what, inView.peek());
          }}
        >
          <Icon name="undo" size={13} /> Undo
        </button>
      )}
    </div>
  );
}
