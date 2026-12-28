// The first line of a page (docs/UI.md "The first line"): what matters now, why, and one button that does it.
import type { JSX } from 'preact';
import { Icon } from '../Icons';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the line
import './say.css';

const ICON = { ok: 'check', warn: 'warn', bad: 'warn', idle: 'power' } as const;

export function Say(props: {
  tone: keyof typeof ICON;
  head: string;
  text: string;
  /** What the button says; null: there is nothing to press. */
  label: string | null;
  go: () => void;
}): JSX.Element {
  const { tone, head, text, label, go } = props;
  return (
    <div class={`say-line ${tone}`}>
      <Icon name={ICON[tone]} size={20} />
      <p>
        <b>{head}</b> {text}
      </p>
      {label !== null && (
        <button type="button" class="k-btn primary" data-cue="ui_click" onClick={go}>
          {label}
        </button>
      )}
    </div>
  );
}
