// The rows of the "Set up" sheet (SetupSheet.tsx): an answer to choose, figures before and after, and a line with a tick.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import type { Change, Choice } from './setupTypes';

export function Option({ c, on, tag, pick }: { c: Choice; on: boolean; tag: boolean; pick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a native radio brings its own look
      role="radio"
      class={`su-opt ${on ? 'on' : ''}`}
      data-cue="ui_tab_switch"
      aria-checked={on}
      disabled={c.why !== null}
      onClick={pick}
    >
      <i aria-hidden="true" />
      <span>
        <b>{c.name}</b> {tag && <em>suggested</em>}
        <span class="su-text">{c.why ?? c.text}</span>
      </span>
    </button>
  );
}

const figure = (x: Change, n: number): string => (x.unit === 'K' ? `${Math.floor(n / 1024)}K` : String(n));

export function Bar({ x }: { x: Change }): JSX.Element {
  const most = Math.max(1, x.from, x.to) * 1.1,
    wide = (n: number): string => `${(n / most) * 100}%`;
  return (
    <div class="su-bar">
      <span>{x.name}</span>
      <span class="su-rail" aria-hidden="true">
        <i class="up" style={{ width: wide(x.to) }} />
        <i style={{ width: wide(Math.min(x.from, x.to)) }} />
      </span>
      <b>
        {figure(x, x.from)}{' '}
        <span class={x.to > x.from ? 'up' : ''}>
          <span aria-hidden="true">→</span>
          <span class="sr-only">then</span> {figure(x, x.to)}
        </span>
      </b>
    </div>
  );
}

export function Check({ ok, name, text }: { ok: boolean; name: string; text: string }): JSX.Element {
  return (
    <p class={`su-check ${ok ? '' : 'no'}`}>
      <Icon name={ok ? 'check' : 'warn'} size={14} />
      <span>
        {name !== '' && <b>{name}</b>} {text}
      </span>
    </p>
  );
}
