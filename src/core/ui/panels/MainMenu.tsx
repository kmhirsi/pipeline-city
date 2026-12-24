/* oxlint-disable import/max-dependencies -- the main menu puts its rows, its screens and the save loading together, each in its own module */
import type { VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { bootProgress } from '@/app/boot';
import { autosaveOffer, previousOffer } from '@/app/store';
import { BUILD_HASH } from '../build';
import { bootLine } from '../bootLine';
import { DisplayTitle, KeyHints, TraceLayer } from '../kit/Pipeline';
import { PHONE_QUERY } from '../kit/pipelineMarks';
import { buildOpen, galleryOpen, settingsOpen } from '../state';
import { loadOffer } from './loadgame';
import { spineNav } from './mainMenuParts';
import { menuRows } from './menuRows';
import { focusGroup, groupsIn, menuKey } from './menuSpine';
import { newGameOpen } from './newGameState';
import { mouseMayMoveFocus } from '../menuNav';
import { SettingsScreen } from './Settings';

// The MAIN MENU (screens 01 to 03 of docs/pipeline-city-menu-ui): a spine of rows over the live room, with the display title and its
// strip. 01 has a save (Continue is the hero row, a card with Play), 02 has none, 03 is the loading screen while the 3D world boots
// (Build my PC and Gallery wait). The spine is a nav of plain buttons, one row each: the rows of `menuRows`, then Previous save,
// Load file and Settings. Each row starts with an icon in a cell; the lit trace runs from the title's strip to the chosen cell.
// Keys: ↑ ↓ move between rows, Enter opens. The mouse does not move focus for one second after a key press. Styles: ui.css (the Pipeline section).

const desktopOnly = () => !matchMedia(PHONE_QUERY).matches;

const TAGLINE = 'Build a computer part by part. Then put it to work.';
const HINTS: Parameters<typeof KeyHints>[0]['items'] = [
  [['↑', '↓'], 'Move'],
  [['Enter'], 'Open'],
];

function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(desktopOnly);
  useEffect(() => {
    const mq = matchMedia(PHONE_QUERY);
    const on = () => {
      setDesktop(desktopOnly());
    };
    mq.addEventListener('change', on);
    return () => {
      mq.removeEventListener('change', on);
    };
  }, []);
  return desktop;
}

/** The chosen group: it follows the focus, the pointer and the arrows. `shape` is what changes the menu's rows. */
function useSpine(shape: { modal: boolean; saved: boolean; ready: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const lastKey = useRef<number | null>(null);

  // The first enabled group takes focus when the menu shows.
  useEffect(() => {
    if (shape.modal) {
      return;
    }
    const [first] = groupsIn(root);
    if (first !== undefined) {
      setAt(first);
      focusGroup(root, first);
    }
    // (re-run only when the menu's shape changes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape.modal, shape.saved, shape.ready]);

  // A resting mouse does not steal focus after a key press.
  const onEnter = (g: number) => {
    if (mouseMayMoveFocus(lastKey.current, Date.now())) {
      setAt(g);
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
  return { root, at, onEnter, onKey };
}

function MenuTitle({ loading, boot }: { loading: boolean; boot: typeof bootProgress.value }) {
  const { label, share } = boot;
  return loading ? (
    <DisplayTitle lines={['Pipeline', 'City']} share={share} meta={bootLine(label, share)} />
  ) : (
    <DisplayTitle lines={['Pipeline', 'City']} meta={TAGLINE} />
  );
}

/** `ready`: the 3D world is up. Build my PC and Gallery need it; the rest works while it loads (a game chosen starts after, `startSim`). */
export function MainMenu({ ready = true }: { ready?: boolean }): VNode {
  const offer = autosaveOffer.value;
  // Read here, so a change redraws the whole menu with its trace.
  const previous = previousOffer.value;
  const boot = bootProgress.value;
  const modal =
    newGameOpen.value || loadOffer.value !== null || settingsOpen.value || galleryOpen.value || buildOpen.value;
  const desktop = useDesktop();
  const rows = menuRows(offer, ready);
  const { root, at, onEnter, onKey } = useSpine({ modal, saved: offer !== null, ready });
  const fileIn = useRef<HTMLInputElement>(null);

  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the menu takes the keys of the focused rows inside it */}
      <div
        class={`pl-menu mainmenu ${ready ? '' : 'loading'} ${offer ? '' : 'nosave'}`}
        ref={root}
        onKeyDown={onKey}
        inert={modal}
      >
        <div class="pl-stack">
          <MenuTitle loading={!ready} boot={boot} />
          {spineNav({ rows, at, onEnter, previous, fileIn })}
          {desktop && <KeyHints items={HINTS} />}
          <TraceLayer root={root} at={at} />
        </div>
        <p class="pl-ver">{`build ${BUILD_HASH}`}</p>
      </div>
      <SettingsScreen />
    </>
  );
}
