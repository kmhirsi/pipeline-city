// A part of the shop's list: its rung with what sets it apart in place of the tier, what it is best at, and the button to compare it.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { Rung } from '../PickerRung';
import type { LadderStep } from '../pickerTypes';
import { factOf } from './facts';
import type { FitLine } from './fit';
import * as state from './state';

/** Which part of the list is the best at each of the three. */
export type Best = Record<'one' | 'all' | 'watt', string>;

const TAGS: readonly [keyof Best, string, string][] = [
  ['one', 'Quickest job', 'The quickest at one job of your clients'],
  ['all', 'Most work', 'The most work at once for your clients'],
  ['watt', 'Least power', 'The most work for each watt'],
];

function Tags({ id, best }: { id: string; best: Best }): JSX.Element {
  return (
    <span class="ch-tags">
      {TAGS.filter(([key]) => best[key] === id).map(([key, word, title]) => (
        <b key={key} title={title}>
          {word}
        </b>
      ))}
    </span>
  );
}

function CompareButton({ id }: { id: string }): JSX.Element {
  const on = state.marked.value.includes(id);
  return (
    <button
      type="button"
      class="ch-cmp"
      aria-pressed={on}
      title="Mark two parts to see them side by side"
      onClick={() => {
        state.mark(id);
      }}
    >
      <Icon name={on ? 'check' : 'gauge'} size={11} /> Compare
    </button>
  );
}

export function ChoiceTile(props: {
  step: LadderStep;
  picked: boolean;
  setPicked: (id: string) => void;
  best: Best | null;
  /** What the machine has against the part, if it is not in it. */
  bad: FitLine | undefined;
  compare: boolean;
}): JSX.Element {
  const { step, picked, setPicked, best, bad, compare } = props,
    id = step.specId,
    head = factOf(id);
  return (
    <div class={`ch-tile ${picked ? 'picked' : ''} ${state.marked.value.includes(id) ? 'marked' : ''}`}>
      <Rung step={step} picked={picked} onPick={setPicked} head={head} />
      {best && <Tags id={id} best={best} />}
      {bad !== undefined && (
        <span class="ch-no" title={`${bad.label}: ${bad.text}`}>
          <Icon name="warn" size={10} /> {bad.short ?? bad.label}
        </span>
      )}
      {compare && <CompareButton id={id} />}
    </div>
  );
}
