// The keyboard of the open laptop, and where the focus goes.

import { useEffect, useRef } from 'preact/hooks';
import { holdActive } from '@/core/ui/state';
import * as laptop from './laptopState';

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'preventDefault' | 'stopPropagation'>;

/** What a key does while the laptop is open. A message that holds the clock stands over it, and has the keys first. */
export function onKey(e: Key): void {
  if (e.ctrlKey || e.metaKey || e.altKey || holdActive.peek()) {
    return;
  }
  if (e.key === 'Escape') {
    // (spent here: the page's own Escape would find nothing open, and bring up the game's menu)
    e.preventDefault();
    e.stopPropagation();
    laptop.closeLaptop();
    return;
  }
  const app = /^[1-4]$/u.test(e.key) ? laptop.APPS[Number(e.key) - 1] : undefined;
  if (app) {
    e.preventDefault();
    e.stopPropagation();
    laptop.showApp(app);
  }
}

/** Puts the focus in the laptop and listens; what it returns undoes both. */
function takeKeys(box: HTMLElement | null): () => void {
  const before = document.activeElement;
  box?.focus();
  globalThis.addEventListener('keydown', onKey, true);
  return () => {
    globalThis.removeEventListener('keydown', onKey, true);
    if (before instanceof HTMLElement) {
      before.focus();
    }
  };
}

/** Escape shuts the laptop, 1 to 4 switch its apps (while it is open the digits are its own, not the dock's). The focus goes in, and back out at the end. */
export function useLaptopKeys(open: boolean): { current: HTMLDivElement | null } {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => (open ? takeKeys(box.current) : undefined), [open]);
  return box;
}
