// The keyboard in a message that holds the clock (kit/Held.tsx), and the Tab ring every dialog can share.

import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { focusedElement } from '../focused';

/** A press on the dim layer (or on the text) must not take the focus from the message's button. */
export const keepFocus = (e: Event): void => {
  e.preventDefault();
};

/** Tab stays inside `box`: from its last item to its first, and back with Shift. */
export function trapTab(e: KeyboardEvent, box: HTMLElement): void {
  const items = [...box.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), [tabindex="0"]')];
  const [first] = items;
  const last = items.at(-1);
  if (!first || !last) {
    return;
  }
  const active = document.activeElement;
  const edge = e.shiftKey ? first : last;
  if (active === edge || !box.contains(active)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

/** The one button that lets the game go on. */
const goOn = (box: HTMLElement | null): HTMLElement | null => box?.querySelector<HTMLElement>('button.primary') ?? null;

/** What a key does while the message is up. True: the key is spent, no other listener of the page may have it. */
export function heldKey(e: KeyboardEvent, box: HTMLElement | null, close: () => void): boolean {
  if (!box || e.ctrlKey || e.metaKey || e.altKey) {
    return false;
  }
  if (e.key === 'Escape') {
    if (!e.repeat) {
      close();
    }
    return true;
  }
  if (e.key === 'Enter' && !e.repeat && !box.contains(document.activeElement)) {
    goOn(box)?.click();
    return true;
  }
  if (e.key === 'Tab') {
    trapTab(e, box);
  }
  return false;
}

/**
 * The message takes the focus on its main button, so Enter and Space go on at once. Esc closes it, Tab stays inside, and the focus goes back
 * where it was. The listener comes before the page's own (`capture`): Esc must not also open the menu or close a card behind the message.
 */
export function useHeldFocus(box: RefObject<HTMLElement | null>, close: () => void): void {
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    const before = focusedElement();
    goOn(box.current)?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (
        heldKey(e, box.current, () => {
          closeRef.current();
        })
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => {
      globalThis.removeEventListener('keydown', onKey, true);
      if (before && document.contains(before)) {
        before.focus();
      }
    };
  }, [box]);
}
