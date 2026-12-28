// What a press on an alert does in the game, on its mark, on its line in the list and on the toast that says the same: it leads to the fix. An alert about a thing
// opens the card of that thing (the loose cable, the part, the empty socket), whose first button is the fix. One about no thing opens the place that has the fix.
import { networkLens, selected } from '@/app/hover';
import { snapshot } from '@/app/store';
import { openMachine, openShopAt, osOpen } from '@/core/ui/state';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import { ladderFor, nextUpgrade } from '@/features/economy/ui/shop/pickerLadder';
import type { Snapshot } from '@/worker/game/game';
import { flyTo } from '../../render/board';
import { ONE_DRIVE_OS } from '../../sim/alerts/run';
import type { Alert } from '../../sim/alerts/types';

/** The id the card is about; null when the alert is about no thing of the world. */
export function cardOf({ at, part, cable }: Alert): string | null {
  if (cable !== undefined) {
    return `cable.${cable}`;
  }
  return at?.startsWith('seat.') === true ? at.replace(/^seat\./u, 'cable.') : (part ?? at);
}

/** The Shop at the next part of a kind; at the top tier there is nothing to buy, and the card of the part says so. */
export const shopFor =
  (kind: PickerKind, card: string): ((s: Snapshot) => void) =>
  (s) => {
    // (a part that a later level sells is no fix while the shop has one now)
    const ladder = ladderFor(s, kind),
      next = nextUpgrade(ladder.filter((r) => r.state !== 'level' && r.state !== 'locked')) ?? nextUpgrade(ladder);
    if (next === undefined) {
      selected.value = card;
    } else {
      openShopAt(next.specId);
    }
  };

const restart = (): void => {
  selected.value = 'power';
};

/** Where the fix of an alert about no thing is. */
const PLACES: Record<string, (s: Snapshot) => void> = {
  'key-ignored': restart,
  stopped: restart,
  'os-full': shopFor('os', 'bay'),
  'spool-full': (s) => {
    shopFor(s.os?.tier === ONE_DRIVE_OS ? 'os' : 'storage', 'bay')(s);
  },
  'memory-full': shopFor('ram', 'dimm0'),
  'link-down': () => {
    networkLens.value = true;
  },
  'power-cut': () => {
    openMachine('power');
  },
  'set-failed': () => {
    osOpen.value = true;
  },
};

/** What a press on the alert does, or null: it has nowhere to go. */
export function alertWay(a: Alert): ((s: Snapshot) => void) | null {
  const id = cardOf(a);
  if (id !== null) {
    return () => {
      selected.value = id;
      // (its card alone does not show where the thing is; a plug that has no place of its own is at its socket)
      if (!flyTo(id) && a.at !== null) {
        flyTo(a.at);
      }
    };
  }
  return PLACES[a.id] ?? (a.id.startsWith('health:') ? restart : null);
}

/** False: there is nothing to pick. */
export function pickAlert(a: Alert): boolean {
  const way = alertWay(a),
    s = snapshot.peek();
  if (way === null || s === null) {
    return false;
  }
  way(s);
  return true;
}
