// A block that never gets lower while the window is open.
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** Keeps a block as high as it ever was, so nothing under it moves when a job goes. A window of another width starts again. */
export function useKeepsHeight(): RefObject<HTMLDivElement | null> {
  const boxRef = useRef<HTMLDivElement>(null),
    keptRef = useRef({ width: 0, height: 0 });
  // (after each draw: every snapshot can make the block higher)
  useLayoutEffect(() => {
    const { current: el } = boxRef;
    if (!el) {
      return;
    }
    const { width, height } = keptRef.current,
      same = width === el.clientWidth;
    if (!same) {
      el.style.minHeight = '';
    }
    keptRef.current = { width: el.clientWidth, height: Math.max(same ? height : 0, el.offsetHeight) };
    el.style.minHeight = `${keptRef.current.height}px`;
  });
  return boxRef;
}
