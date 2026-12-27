/* oxlint-disable import/max-dependencies -- the main menu puts its rows, its words of the load and the keys together, each in its own module */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { bootProgress } from '@/app/boot';
import { autosaveOffer, previousOffer, starting } from '@/app/store';
import { BUILD_HASH } from '../build';
import { bootLine } from '../bootLine';
import { mouseMayMoveFocus } from '../menuNav';
import { menuNav } from './mainMenuParts';
import { menuRows } from './menuRows';
import { focusGroup, groupsIn, menuKey } from './menuSpine';
import { underScreen } from './underScreen';

// The MAIN MENU (docs/UI.md "The main menu"): the name of the game and one list of rows on the plain wall of the room, where the camera of
// `app/menu/shot.ts` leaves it free. A trace runs from the name down through a node at each row; it fills with the load of the 3D world, and the
// node of the chosen row is lit. While the world loads, Build my PC and Gallery wait; the rest works (a game chosen starts after, `onceBooted`).
// The page's first frame has the same picture, name and trace, before any script (index.html, `#boot`).
// Keys: ↑ ↓ move between rows, Enter opens. The mouse does not move the focus for one second after a key press. Styles: menu.css.

/** The chosen row: it follows the focus, the pointer and the arrows. `shape` is what changes the menu's rows. */
function useSpine(shape: { away: boolean; saved: boolean; ready: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const lastKey = useRef<number | null>(null);

  // The first enabled row takes the focus when the menu shows, and the row that opened a screen when that closes.
  useEffect(() => {
    if (shape.away) {
      return;
    }
    const rows = groupsIn(root),
      g = rows.includes(at) ? at : rows[0];
    if (g !== undefined) {
      setAt(g);
      focusGroup(root, g);
    }
    // (re-run only when the menu's shape changes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape.away, shape.saved, shape.ready]);

  // A resting mouse does not steal focus after a key press.
  const onHover = (g: number) => {
    if (mouseMayMoveFocus(lastKey.current, Date.now())) {
      focusGroup(root, g);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      return;
    }
    // oxlint-disable-next-line react/immutability -- a ref: its write draws nothing
    lastKey.current = Date.now();
    menuKey({ root, setAt }, e);
  };
  return { root, at, setAt, onHover, onKey };
}

/** What happens now, under the name: the load of the 3D world, or the game that starts. Nothing once the room is there. */
function stageText(ready: boolean, starts: boolean, { label, share }: typeof bootProgress.value): string {
  if (starts) {
    return ready ? 'Starting…' : 'Getting the room ready…';
  }
  return ready ? '' : bootLine(label, share);
}

/** A game starts, or it shows now and this menu fades: the rows that went at Start do not come back for the fade. */
function useStarts(gone: boolean): boolean {
  const starts = starting.value,
    [went, setWent] = useState(false);
  useLayoutEffect(() => {
    if (starts || !gone) {
      setWent(starts);
    }
  }, [starts, gone]);
  return starts || (gone && went);
}

interface Shown {
  /** The 3D world is up. */
  ready?: boolean;
  /** A game shows, and the menu fades over it. */
  gone?: boolean;
  /** The player comes back from a game: the menu waits for the camera. */
  back?: boolean;
}

export function MainMenu({ ready = true, gone = false, back = false }: Shown): VNode {
  const offer = autosaveOffer.value,
    previous = previousOffer.value,
    boot = bootProgress.value,
    starts = useStarts(gone),
    under = underScreen.value,
    away = gone || starts || under;
  const { root, at, setAt, onHover, onKey } = useSpine({ away, saved: offer !== null, ready });
  const fileIn = useRef<HTMLInputElement>(null);
  const state = [
    ready ? '' : 'loading',
    offer ? '' : 'nosave',
    under ? 'under' : '',
    starts ? 'starts' : '',
    gone ? 'gone' : '',
    back ? 'back' : '',
  ];

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the menu takes the keys of the focused rows inside it
    <div class={`mainmenu ${state.filter(Boolean).join(' ')}`} ref={root} onKeyDown={onKey} inert={away}>
      <h1 class="mm-title">Pipeline City</h1>
      <p
        class={`mm-stage ${starts ? 'starting' : ''}`}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
        role="status"
        aria-live="polite"
      >
        {stageText(ready, starts, boot)}
      </p>
      {menuNav({ rows: menuRows(offer, previous, ready), at, onEnter: setAt, onHover, fileIn, share: boot.share })}
      <p class="mm-build">{`build ${BUILD_HASH}`}</p>
    </div>
  );
}
