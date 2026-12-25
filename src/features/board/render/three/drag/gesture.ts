// The pointer gesture of a drag: the window listeners from the press to the release. The game's drags (drag3d.ts), a cable's on Build my PC's stage
// (`buildstage/cablehand.ts`) and a part's there (`ui/builddrag.ts`) all follow the pointer here.
import { hover } from '@/app/hover';
import type { Point, Release } from './types';

export type Press = Point & { id: number; target: EventTarget | null };

export interface Gesture {
  /** Shows the drag, before its first move. */
  start: () => void;
  move: (at: Point) => void;
  /** The drag ends. Not called for a press that never became a drag. */
  finish: (at: Release) => void;
  /** A press that is a click until it moves this far (px); without it the press is a drag at once. */
  slop?: { px: number; click: () => void };
}

type PointerType = 'pointermove' | 'pointerup' | 'pointercancel';

function capture({ id, target }: Press): void {
  try {
    if (target instanceof Element) {
      target.setPointerCapture(id);
    }
  } catch {
    /* not capturable */
  }
}

/** The listeners of one pointer: moves, the release, a cancel. */
function watch(
  { id, signal }: { id: number; signal: AbortSignal },
  type: PointerType,
  handle: (at: Point) => void,
): void {
  globalThis.addEventListener(
    type,
    (m: PointerEvent) => {
      if (m.pointerId === id) {
        handle({ cx: m.clientX, cy: m.clientY });
      }
    },
    { capture: true, signal },
  );
}

/** What gives a drag up besides its pointer: Escape, and the window losing the focus. */
function watchGiveUp(signal: AbortSignal, giveUp: () => void): void {
  globalThis.addEventListener(
    'keydown',
    (k: KeyboardEvent) => {
      if (k.key === 'Escape') {
        k.stopPropagation();
        giveUp();
      }
    },
    { capture: true, signal },
  );
  globalThis.addEventListener('blur', giveUp, { signal });
}

/** Follow a press to its release. Gives what calls the drag off. */
export function follow(press: Press, { start, move, finish, slop }: Gesture): () => void {
  const { id, cx, cy } = press,
    done = new AbortController(),
    { signal } = done;
  let last: Point = { cx, cy },
    dragging = false;
  const drag = (): void => {
    dragging = true;
    hover.value = null;
    start();
    capture(press);
  };
  const end = (at: Point, cancelled: boolean): void => {
    if (signal.aborted) {
      return;
    }
    done.abort();
    if (dragging) {
      finish({ ...at, cancelled });
    } else if (!cancelled) {
      slop?.click();
    }
  };
  const giveUp = (): void => {
      end(last, true);
    },
    slack = slop?.px ?? 0;
  if (!slop) {
    drag();
    move(last);
  }
  watch({ id, signal }, 'pointermove', (at) => {
    last = at;
    if (!dragging && Math.hypot(at.cx - cx, at.cy - cy) >= slack) {
      drag();
    }
    if (dragging) {
      move(at);
    }
  });
  watch({ id, signal }, 'pointerup', (at) => {
    end(at, false);
  });
  watch({ id, signal }, 'pointercancel', (at) => {
    end(at, true);
  });
  watchGiveUp(signal, giveUp);
  return giveUp;
}
