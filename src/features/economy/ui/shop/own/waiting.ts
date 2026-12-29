// The PCs and the racks that stand nowhere in the room: they lie in Parts until the player gives each one a place (docs/ROOM_PLACES.md "In the hand").
import { computed, effect } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import { rackTitleOf } from '@/app/placeChoices';
import type * as choices from '@/app/placeChoices';
import { putDown, takeInHand } from '@/app/placeHand';
import { siteView } from '@/app/siteView';
import { purchase } from '@/app/store';
import { closeShop, inventoryOpen, newPcOpen } from '@/core/ui/state';
import type { SnapSite } from '@/worker/game/typesSite';
import { SECOND_PC } from '../../../sim/machineOffers';

export interface Waiting {
  key: string;
  thing: choices.Thing;
  name: string;
  /** The picture of it: a case's, or a rack's offer. */
  art: string;
  /** What is in it: "9 units, 1 server". */
  holds: string;
}

/** What is in a rack ("9 units, 2 servers"), and its picture: the one of the offer that is most like it. */
function rackCard(rack: SnapSite['racks'][number]): Waiting {
  const { id, kind, units, gear } = rack,
    n = gear.filter((g) => g.kind === 'server').length,
    half = n === 0 ? 'rack1b' : 'rack1';
  return {
    key: `rack${id}`,
    thing: { rack: id },
    name: rackTitleOf(rack),
    art: kind === 'full' ? 'rack2' : half,
    holds: n === 0 ? `${units} units` : `${units} units, ${n} ${n === 1 ? 'server' : 'servers'}`,
  };
}

/** Everything that waits, the PCs first. */
export const waiting = computed<readonly Waiting[]>(() => {
  const { machines } = machinesView.value,
    site = siteView.value;
  return [
    ...machines
      .filter((m) => m.place === null)
      .map((m) => ({
        key: `pc${m.id}`,
        thing: { machine: m.id },
        name: m.name,
        art: `case${m.caseTier ?? 0}`,
        holds: 'with all its parts',
      })),
    ...(site?.racks ?? []).filter((r) => r.place === null).map((r) => rackCard(r)),
  ];
});

/** What waited when the player bought a machine; null: nothing is on its way. */
let before: ReadonlySet<string> | null = null;

/** The next thing that comes into Parts goes straight into the hand: the shop closes, and the player chooses its place. */
export function handNext(): void {
  before = new Set(waiting.peek().map((w) => w.key));
}

/** Buys a rack. For a PC the player chooses the parts first: its sheet opens. */
export function buyWhole(specId: string): void {
  if (specId === SECOND_PC.id) {
    newPcOpen.value = true;
    return;
  }
  handNext();
  purchase(specId);
}

effect(() => {
  const came = waiting.value.find((w) => before?.has(w.key) === false);
  if (came) {
    before = null;
    closeShop();
    takeInHand(came.thing);
  }
});

// A rack that is put down stands on the floor, where the window of Parts hides most of it, and takes no part itself: the window closes. A PC takes its parts at once.
effect(() => {
  const put = putDown.value;
  if (put !== null && put.place !== null && 'rack' in put.thing) {
    inventoryOpen.value = false;
  }
});
