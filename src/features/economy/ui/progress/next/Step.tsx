// The line under the level bar: the worst problem, why it is there, and one press that does something about it; then the others in a list. After a press it says what was
// done, with Undo.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { snapshot } from '@/app/store';
import { gameMenuOpen, holdActive } from '@/core/ui/state';
import { Icon } from '@/core/ui/kit/Icons';
import * as advices from './advice';
import { FixButton } from './FixButton';
import { done } from './nextGo';
import { adviceNow } from './nextNow';
import { Told } from './Told';

const Row = ({ advice }: { advice: advices.Advice }): JSX.Element => (
  <li class={`nl-row ${advice.weight}`}>
    <span class="nl-tag">{advices.tagOf(advice)}</span>
    <p class="nl-say">
      <b>{advice.head}</b>
      <span>{advice.why}</span>
    </p>
    <FixButton advice={advice} small />
  </li>
);

export function Step(): JSX.Element | null {
  const [open, setOpen] = useState(false),
    said = done.value,
    // (a part that waits has a line of its own, with the same press: `SwapNote.tsx`)
    list = adviceNow.value.filter((a) => a.id !== 'swap'),
    [first, ...rest] = list;
  if (snapshot.value === null || holdActive.value || gameMenuOpen.value) {
    return null;
  }
  if (said) {
    return <Told what={said} />;
  }
  if (!first) {
    return null;
  }
  return (
    <div class="next-box">
      <div class={`next-line k-plate ${first.weight}`}>
        <Icon name={first.weight === 'more' ? 'up' : 'warn'} size={20} />
        <p class="nl-say">
          <b>{first.head}</b>
          <span>{first.why}</span>
        </p>
        <FixButton advice={first} />
        {rest.length > 0 && (
          <button
            type="button"
            class="k-btn sm"
            data-cue="ui_click"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? 'Less' : `${rest.length} more`}
          </button>
        )}
      </div>
      {open && rest.length > 0 && (
        <ul class="next-list k-plate">
          {rest.map((a) => (
            <Row key={a.id} advice={a} />
          ))}
        </ul>
      )}
    </div>
  );
}
