// The frame of every message that holds the clock (docs/UI.md "What pauses the game"): the scene goes dim, the message takes the middle of
// attention, and its first line says that the game is paused and what lets it go on. Keyboard: kit/heldFocus.ts. Styles: shell.css.

import type { ComponentChildren, JSX, RefObject } from 'preact';
import { keepFocus } from './heldFocus';
import type { HeldAt } from './heldTypes';
import { Icon } from './Icons';

interface LayerProps {
  at: HeldAt;
  /** The dim layer: the tutorial's guidance cuts the hole for its target in it (`drawHole`). */
  dimRef?: RefObject<HTMLDivElement | null>;
  children: ComponentChildren;
}

export function HeldLayer({ at, dimRef, children }: LayerProps): JSX.Element {
  return (
    <div class="held" data-at={at}>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it only keeps the focus on the button: nothing to press */}
      <div class="held-dim" ref={dimRef ?? null} onMouseDown={keepFocus} />
      {children}
    </div>
  );
}

/** The first line of the message: the game is paused, and what lets it go on ("you press Got it"). */
export function HeldTag({ until }: { until: string }): JSX.Element {
  return (
    <p class="held-tag">
      <Icon name="pause" size={13} />
      <span>
        <b class="held-word">Game paused</b> until {until}
      </span>
    </p>
  );
}
