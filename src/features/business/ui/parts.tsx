// The small pieces that the laptop's screens share: its icons, a bar, a line of text with a tone, and a row of choices.

import type { ComponentChildren, JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { rem } from '@/core/ui/kit/units';
import type { Fact } from './facts';
import * as fmt from './format';
import { isOwn, OWN_ICONS } from './glyphs';
import type * as glyphs from './glyphs';

/** An icon of the laptop or of the shared kit, at one size for both (design units). */
export function Glyph({ name, size = 18 }: { name: glyphs.GlyphName; size?: number }): JSX.Element {
  if (!isOwn(name)) {
    return <Icon name={name} size={size} class="lap-i" />;
  }
  return (
    <svg
      class="ico lap-i lap-own"
      style={{ width: rem(size), height: rem(size) }}
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      {OWN_ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const TONE_ICON: Readonly<Record<Fact['tone'], glyphs.GlyphName>> = {
  ok: 'check',
  warn: 'warn',
  bad: 'warn',
  plain: 'gauge',
};

/** A line of fact with its icon: the tone is in the icon and its colour, the words say the same. */
export function Say({ fact, children }: { fact: Fact; children?: ComponentChildren }): JSX.Element {
  return (
    <div class={`lap-say ${fact.tone}`}>
      <Glyph name={TONE_ICON[fact.tone]} />
      <span>{fact.text}</span>
      {children}
    </div>
  );
}

export function Bar({ part, kind = '' }: { part: number; kind?: 'mute' | '' }): JSX.Element {
  return (
    <span class={`lap-bar ${kind}`} aria-hidden="true">
      <i style={fmt.width(part)} />
    </span>
  );
}

export interface Choice<T> {
  value: T;
  body: ComponentChildren;
  off?: boolean;
}

/** The choice an arrow key moves to, past the ones that are off; undefined for another key. */
function moved<T>(choices: readonly Choice<T>[], value: T, key: string): Choice<T> | undefined {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key];
  const on = choices.filter((c) => c.off !== true);
  const at = on.findIndex((c) => c.value === value);
  return step === undefined || on.length === 0 ? undefined : on[(at + step + on.length) % on.length];
}

/** A row of cards of which one is chosen: Tab reaches the chosen one, the arrows move the choice. */
export function Choices<T extends string | number>({
  label,
  choices,
  value,
  onPick,
  class: cls = '',
}: {
  label: string;
  choices: readonly Choice<T>[];
  value: T;
  onPick: (value: T) => void;
  class?: string;
}): JSX.Element {
  return (
    <div class={`lap-opts ${cls}`} role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <button
          type="button"
          key={c.value}
          class="lap-opt"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a card with several lines: a radio input cannot hold them
          role="radio"
          data-cue="ui_click"
          data-choice={c.value}
          aria-checked={c.value === value}
          tabIndex={c.value === value ? 0 : -1}
          disabled={c.off === true}
          onClick={() => {
            onPick(c.value);
          }}
          onKeyDown={(e) => {
            const next = moved(choices, value, e.key);
            if (next) {
              e.preventDefault();
              e.stopPropagation();
              onPick(next.value);
              e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-choice="${next.value}"]`)?.focus();
            }
          }}
        >
          {c.body}
        </button>
      ))}
    </div>
  );
}
