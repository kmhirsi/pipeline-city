// What the room says while its window is shut: a notice when a breaker lets go or is about to, when a wire gets warm and when the room is hot, and the
// word beside the watts in the top bar (`roomTrouble`). Loaded with the window (`RoomPower.tsx`).
import { effect } from '@preact/signals';
import { siteView } from '@/app/siteView';
import { snapshot } from '@/app/store';
import { roomPowerOpen, roomTrouble, tellTrouble } from '@/core/ui/state';
import type { SnapSite } from '@/worker/game/typesSite';
import { alertsOf, trouble } from './roomPowerModel';

/** What stood at the last snapshot. */
let before: ReadonlySet<string> = new Set();

function tell(site: SnapSite): void {
  const now = alertsOf(site);
  const tick = snapshot.peek()?.baseTick ?? 0;
  const fresh = roomPowerOpen.peek() ? [] : now.filter((x) => !before.has(x.id)); // (the open window shows it)
  for (const a of fresh) {
    // (a breaker that lets go speaks every time, the others once in a while)
    const id = a.always ? `${a.id}:${tick}` : a.id;
    tellTrouble({ id, text: a.text, room: true, ...(a.mild ? {} : { risk: true }) });
  }
  before = new Set(now.map((a) => a.id));
}

effect(() => {
  const site = siteView.value;
  roomTrouble.value = site && trouble(site);
  if (site) {
    tell(site);
  } else {
    before = new Set();
  }
});
