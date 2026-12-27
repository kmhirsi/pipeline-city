/* oxlint-disable import/max-dependencies -- the one place that joins the director to the page's signals */
// initAudio(): wired once from main.tsx. Unlock on the first gesture, load after `booted`, and the director follows each snapshot,
// the clock (`readUi`) and the screen (`readScene`). The director also drives the ambience (ambience.ts).
import { effect } from '@preact/signals';
import { booted } from '../boot';
import { inView, machinesView } from '../machinesView';
import { played } from '../store';
import { debugOn } from '../debugflag';
import * as audioDirector from './director';
import { applyMix, engineSink, setHidden, startLoading, unlockOnGesture } from './engine';
import { audioMix } from './mix';
import { hearContacts } from './contacts';
import { hearFrom } from './ears';
import { rackLoad } from './rackAmbience';
import { studioMachine } from './studio';
import { installUiCues } from './uiListener';

/** The screen the room loop follows. Until the boot screen has gone there is no screen yet (`boot`): the room loop waits. */
export function sceneOf(s: { booted: boolean; build: boolean; gallery: boolean; game: boolean }): audioDirector.Scene {
  if (!s.booted) {
    return 'boot';
  }
  if (s.build) {
    return 'build';
  }
  if (s.gallery) {
    return 'gallery';
  }
  return s.game ? 'game' : 'menu';
}

const showCueBoard = async (): Promise<void> => {
  const m = await import('./cueBoard');
  m.mountCueBoard();
};

/** Loads the sounds once the boot screen has gone (once),and with `?debug` in `query` the cue board too. */
function loadAfterBoot(query: string): void {
  let loading = false;
  effect(() => {
    if (booted.value && !loading) {
      loading = true;
      startLoading();
      if (debugOn(query)) {
        void showCueBoard();
      }
    }
  });
}

/** The director hears what the room reports: what the hands touch, and how far the eye is from the racks. */
function hearTheRoom(director: Pick<ReturnType<typeof audioDirector.createDirector>, 'onContact' | 'onEars'>): void {
  hearContacts((c) => {
    director.onContact(c);
  });
  hearFrom((ears) => {
    director.onEars(ears);
  });
}

/**
 * `search` defaults to the page's query string, read here (not at import), so a test without `location` can call it.
 * `readUi` gives the clock's speed, the hold on it and a crash. `readScene` says which screen shows (the room loop plays in menu and game).
 * They run in effects, so the signals they read are followed.
 */
export function initAudio(
  search?: string,
  readUi?: () => audioDirector.UiInput,
  readScene?: () => audioDirector.Scene,
): void {
  const director = audioDirector.createDirector(engineSink);
  unlockOnGesture(() => {
    director.onUnlock();
  });
  installUiCues();
  hearTheRoom(director);
  // The hidden tab fades the sound and suspends the context (engine.ts `setHidden`). Only visibility drives it.
  // The music follows too (ticket #63): it ignores state while hidden and sets it at once on return.
  const hide = (h: boolean) => {
    const droppedMusic = setHidden(h);
    director.onHidden(h, droppedMusic);
  };
  hide(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', () => {
    hide(document.visibilityState === 'hidden');
  });
  effect(() => {
    applyMix(audioMix.value);
  });
  loadAfterBoot(search ?? (typeof location === 'undefined' ? '' : location.search));
  effect(() => {
    const s = played.value; // (the game behind the main menu is silent)
    if (s) {
      const id = inView.peek(); // (the store sets both in one batch)
      director.onRacks(rackLoad(s, machinesView.peek().machines, id));
      director.onSnapshot(s, id);
    } else {
      director.reset();
    }
  });
  if (readUi) {
    effect(() => {
      director.onUi(readUi());
    });
  }
  if (readScene) {
    effect(() => {
      director.onScene(readScene());
    });
  }
  // The studio's machine (Build my PC sets it while its machine shows): the hum follows it (ticket #66).
  effect(() => {
    director.onStudio(studioMachine.value);
  });
}
