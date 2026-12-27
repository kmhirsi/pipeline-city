// The keyboard of the open laptop, and where the focus goes.

import { useEffect, useRef } from 'preact/hooks';
import * as laptop from './laptopState';

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  if (e.key === 'Escape') {
    laptop.closeLaptop();
    return;
  }
  const app = /^[1-3]$/u.test(e.key) ? laptop.APPS[Number(e.key) - 1] : undefined;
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

/** Escape shuts the laptop, 1 to 3 switch its apps (while it is open the digits are its own, not the dock's). The focus goes in, and back out at the end. */
export function useLaptopKeys(open: boolean): { current: HTMLDivElement | null } {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => (open ? takeKeys(box.current) : undefined), [open]);
  return box;
}
