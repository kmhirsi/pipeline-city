// The ending of the game's first version (SITE.md "The room is full"): when the room fills (`site/sim/full.ts`), the camera pulls back over it while the game runs, then
// the card with the player's story holds the clock until the player goes on. It comes once in a game: the story keeps that in the save. The Room power window opens the
// card again.

import { batch, effect } from '@preact/signals';
import { playCue } from '@/app/audio/engine';
import { finale } from '@/app/finale';
import { dragging } from '@/app/interaction';
import { arriving as comesIn, behindMenu, snapshot } from '@/app/store';
import { autosave } from '@/app/savedGames';
import { requestSave } from '@/app/simRun';
import { arriving as newcomers } from '@/features/economy/ui/shop/choice/newcomers';
import { holdActive, levelUp, roomPowerOpen, setHold } from '@/core/ui/state';
import { markEnded, storyNow } from './story';

/** The card comes after this long (ms) even when no camera says that it has arrived. */
const LONGEST_MS = 20_000;

let late: ReturnType<typeof setTimeout> | undefined;

/** Something else has the player's eye or hand: the ending waits. */
const busy = (): boolean =>
  behindMenu.peek() ||
  comesIn.peek() !== null ||
  levelUp.peek() !== null ||
  newcomers.peek().length > 0 ||
  holdActive.peek() ||
  dragging.peek() !== null;

/** The card, at once: the player does not want to wait, or the camera has arrived. */
export function showCard(): void {
  if (finale.peek() === 'show') {
    finale.value = 'card';
  }
}

export function startFinale(): void {
  markEnded();
  finale.value = 'show';
  playCue('level_up');
  requestSave(autosave);
  late = setTimeout(showCard, LONGEST_MS);
}

/** The card again, from the Room power window: the room beside it, without the way to it. */
export function openStory(): void {
  roomPowerOpen.value = false;
  finale.value = 'card';
}

/** The player goes on: free play. */
export function endFinale(): void {
  batch(() => {
    finale.value = null;
    setHold('levelUp', false);
  });
}

effect(() => {
  if (finale.value !== 'show') {
    clearTimeout(late);
  }
  if (finale.value === 'card') {
    setHold('levelUp', true);
  }
});

effect(() => {
  const s = snapshot.value;
  if (!s) {
    finale.value = null;
    return;
  }
  const at = s.site.power.full?.at ?? null;
  if (at !== null && !s.sandbox && finale.peek() === null && !storyNow().ended && !busy()) {
    startFinale();
  }
});
