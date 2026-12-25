// The USB heap's part of the Status overlay: the count beside the heap, and the list of the keys beside the PC while the pointer is on the heap.
// A click on a row plugs that key (`heldKey.ts`); a click on the heap itself still takes the first one that can run (the world's own click).
import type { ComponentChildren, JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { selected } from '@/app/hover';
import { dragging } from '@/app/interaction';
import { pillPlace } from '@/features/board/ui/status/statusPlace';
import * as follow from '@/features/board/ui/status/useFollow';
import type { Snapshot } from '@/worker/game/game';
import { heapRect, useOnHeap } from './heapRect';
import { KeyList } from './KeyList';

/** The pointer may leave the heap for this long on its way to the list. */
const GRACE_MS = 260;

const pillAt: follow.Place = (size, room) => {
  const heap = heapRect();
  return heap ? pillPlace(heap, size, room) : null;
};

/** What holds the list open besides the heap: the pointer on it, the keyboard's focus in it, or a tap on the pill. */
interface Held {
  pointer: boolean;
  focus: boolean;
  tap: boolean;
}
const NOTHING: Held = { pointer: false, focus: false, tap: false };

/** True at once, false only after the grace. */
function useLinger(want: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = globalThis.setTimeout(
      () => {
        setOn(want);
      },
      want ? 0 : GRACE_MS,
    );
    return () => {
      globalThis.clearTimeout(t);
    };
  }, [want]);
  return want || on;
}

/** The count beside the heap. It opens the list for a finger and for the keyboard. */
function Pill({ n, open, onTap }: { n: number; open: boolean; onTap: () => void }) {
  const box = useRef<HTMLButtonElement>(null);
  follow.useFollow(box, pillAt);
  return (
    <button
      ref={box}
      type="button"
      class="st-at kh-pill k-plate"
      aria-expanded={open}
      title="The keys on the desk"
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse') {
          onTap();
        }
      }}
    >
      {n === 1 ? '1 key' : `${n} keys`}
    </button>
  );
}

/** The box around the pill and the list: the pointer, the keyboard's focus or a tap in it holds the list open. */
function Holder({ hold, children }: { hold: (what: Partial<Held>) => void; children: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent): void => {
      if (!(e.target instanceof Node && box.current?.contains(e.target) === true)) {
        hold({ tap: false, focus: false });
      }
    };
    globalThis.addEventListener('pointerdown', away);
    return () => {
      globalThis.removeEventListener('pointerdown', away);
    };
  }, [hold]);
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the buttons in it act; the box only knows whether the pointer or the focus is in it
    <div
      ref={box}
      class="kh"
      onPointerOver={(e) => {
        hold({ pointer: e.pointerType === 'mouse' });
      }}
      onPointerOut={() => {
        hold({ pointer: false });
      }}
      onFocusIn={(e) => {
        hold({ focus: e.target instanceof Element && e.target.matches(':focus-visible') });
      }}
      onFocusOut={() => {
        hold({ focus: false });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          hold(NOTHING);
        }
      }}
    >
      {children}
    </div>
  );
}

/** `beside`: the world id of the PC the list must not cover. */
export function KeyHeap({ s, beside }: { s: Snapshot; beside: string }): JSX.Element | null {
  const onHeap = useOnHeap(),
    [held, setHeld] = useState(NOTHING);
  const hold = useCallback((what: Partial<Held>) => {
    setHeld((h) => ({ ...h, ...what }));
  }, []);
  const lingers = useLinger(onHeap || held.pointer || held.focus || held.tap);
  // (a card or a drag has the screen: the list goes at once)
  const free = (selected.value ?? '') === '' && dragging.value === null,
    open = lingers && free;
  return s.tray.length > 0 ? (
    <Holder hold={hold}>
      <Pill
        n={s.tray.length}
        open={open}
        onTap={() => {
          hold({ tap: !held.tap });
        }}
      />
      {open && (
        <KeyList
          s={s}
          beside={beside}
          onPick={() => {
            hold({ tap: false, focus: false });
          }}
        />
      )}
    </Holder>
  ) : null;
}
