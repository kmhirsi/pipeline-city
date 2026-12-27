// The card at the end of the game's first version (`RoomFull.tsx`): it opens once, when the room is full (`sim/full.ts`), and holds the clock until the player goes on.

import { effect, signal } from '@preact/signals';
import { behindMenu, snapshot } from '@/app/store';
import { levelUp, setHold } from '@/core/ui/state';
import type { Snapshot } from '@/worker/game/game';

/** A room that has been full for longer than this was full before: the game was loaded, and its card has been seen. */
const NEWS_TICKS = 240;

export const roomFull = signal(false);

/** The room became full just now. */
export const isNews = ({ baseTick, site }: Pick<Snapshot, 'baseTick' | 'site'>): boolean => {
  const at = site.power.full?.at ?? null;
  return at !== null && baseTick - at < NEWS_TICKS;
};

/** The tick of the card that was shown, so that it does not come back while it is still news. */
let shown: number | null = null;

export function dismissRoomFull(): void {
  roomFull.value = false;
  setHold('levelUp', false);
}

effect(() => {
  const s = snapshot.value;
  if (!s) {
    roomFull.value = false;
    shown = null;
    return;
  }
  if (behindMenu.value) {
    roomFull.value = false; // (the menu shows: the game's clock is held already)
    return;
  }
  const at = s.site.power.full?.at ?? null;
  // (a level-up is on the screen: this card waits for the next snapshot)
  if (isNews(s) && at !== shown && levelUp.peek() === null) {
    shown = at;
    roomFull.value = true;
    setHold('levelUp', true);
  }
});
