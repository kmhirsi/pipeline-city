// One app on the Apps tab: its icon, what it is for, its state, and what the player can do with it on the right.

import type { ComponentChildren, JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';

interface Props {
  icon: Parameters<typeof Icon>[0]['name'];
  name: string;
  text: string;
  /** It is on this machine. */
  on: boolean;
  /** The buttons. */
  acts: ComponentChildren;
  children?: ComponentChildren;
}

export function AppCard({ icon, name, text, on, acts, children }: Props): JSX.Element {
  return (
    <article class={`app-card ${on ? 'on' : ''}`} aria-label={name}>
      <span class="app-ico" aria-hidden="true">
        <Icon name={icon} size={24} />
      </span>
      <div class="app-text">
        <h4>{name}</h4>
        <p>{text}</p>
        {children}
      </div>
      <div class="app-acts">{acts}</div>
    </article>
  );
}

/** The state of an app: a word in its colour, then the rest. */
export function AppState({
  line: { word, text, tone },
}: {
  line: { word: string; text: string; tone: string };
}): JSX.Element {
  return (
    <p>
      <b class={`app-word ${tone}`}>{word}</b> {text}
    </p>
  );
}
