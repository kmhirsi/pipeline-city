import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { trapTab } from '@/core/ui/kit/heldFocus';
import { closeMilestones } from '@/core/ui/state';

/** Show the target level near the top, with the level before it peeking in. */
function scrollToLevel(list: HTMLElement | null, target: number): void {
  const row = list?.querySelector<HTMLElement>(`[data-level="${target}"]`);
  if (list && row) {
    list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - row.offsetHeight * 0.6);
  }
}

/**
 * The milestone screen's focus and keys: it focuses its close button and scrolls to the target level, Escape closes it,
 * Tab stays inside, and the focus goes back where it was on close.
 */
export function useModalFocus(
  box: RefObject<HTMLElement | null>,
  list: RefObject<HTMLElement | null>,
  target: number,
): void {
  useEffect(() => {
    const before = document.activeElement;
    box.current?.querySelector<HTMLElement>('button.close')?.focus();
    scrollToLevel(list.current, target);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMilestones();
      } else if (e.key === 'Tab' && box.current) {
        trapTab(e, box.current);
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement && document.contains(before)) {
        before.focus();
      }
    };
  }, [box, list, target]);
}
