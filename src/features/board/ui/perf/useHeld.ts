// Gives an element of the overlay to the placer for as long as it is on the page.
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import type { HeldBoxes } from './heldBox';

/** What moves the boxes of an overlay. */
export interface Placer extends Pick<HeldBoxes, 'hold' | 'mark'> {
  update: () => void;
}

export function useHeld(placer: Placer, key: string, box: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (!box.current) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- noImplicitReturns needs the value
      return undefined;
    }
    const letGo = placer.hold(key, box.current);
    placer.update();
    return letGo;
  }, [placer, key, box]);
  // (a render that changes the box's class takes off the one that shows it)
  useLayoutEffect(() => {
    placer.mark(key);
  });
}
