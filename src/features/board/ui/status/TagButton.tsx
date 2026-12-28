// One small tag of the Status overlay: a name, a state, and with enough space the programs a minute and the number of warnings. `TagFollower` moves it.
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import * as tagFollow from './tagFollow';
import type { Tag } from './tagPlan';
import type { Thing } from './thingTags';

interface TagButtonProps {
  tag: Tag;
  says: Omit<Thing, 'id' | 'machines'>;
  /** What a click does, for a screen reader. */
  label: string;
  onClick: () => void;
  follower: tagFollow.TagFollower;
}

export function TagButton({ tag, says, label, onClick, follower }: TagButtonProps): JSX.Element {
  const box = useRef<HTMLButtonElement>(null),
    key = tagFollow.keyOf(tag),
    { name, word, tone, rate, texts, title } = says;
  useLayoutEffect(() => (box.current ? follower.hold(key, box.current) : undefined), [follower, key]);
  return (
    <button
      ref={box}
      type="button"
      class={`st-at st-other ${tag.form} k-plate`}
      data-tone={tone}
      data-cue="ui_click"
      title={title}
      aria-label={label}
      onClick={onClick}
    >
      <span class="st-state">
        <span class="st-lab">{name}</span>
        <span class="st-word">{word}</span>
      </span>
      {rate !== null && tag.form === 'full' && (
        <span class="st-per">
          <b>{rate}</b>/min
        </span>
      )}
      {texts.length > 0 && tag.form !== 'short' && (
        <span class="st-warned">
          <Icon name="warn" size={18} />
          {texts.length}
        </span>
      )}
      {tag.form === 'full' && <Icon name="next" size={18} class="st-go" />}
    </button>
  );
}
