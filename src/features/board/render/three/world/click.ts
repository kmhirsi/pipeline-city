// A click in the 3D world (board3d.ts): the same quick actions as the 2D renderer's click (`Interact.click`): the power button, a key;
// anything else opens its card.
import { selected } from '@/app/hover';
import { focusMachine, inView } from '@/app/machinesView';
import { pcOf } from '@/app/pcId';
import { ejectKey, plugKey, powerButton, snapshot } from '@/app/store';
import { deviceOfPart } from '@/core/render/parts';
import { clickAir } from './airclick';
import { idAt } from './pointer';
import { serverAt } from './rackids';
import { clickServer, flyToGear } from './serverhands';
import type { At, Drag3D, Scope } from './types';

/** The id a click on `hit` opens: a part of a card, the router's blocks and the board's Ethernet chip stand for their device. */
function clickedId(hit: string, s: ReturnType<typeof snapshot.peek>): string {
  // a part of a graphics card (`pcie1.lane3`) hovers on its own, a click opens the card
  let id = s ? deviceOfPart(hit, s.devices) : hit;
  // a block of the router's detailed view (`router.soc`) is a click on the router
  if (/^router\.[a-z]+$/u.test(id)) {
    id = 'router';
  }
  // a part of the Ethernet chip on the motherboard (`board.nic-mac`) is a click on the board
  if (/^board\.nic-[a-z]+$/u.test(id)) {
    id = 'board';
  }
  return id;
}

/** A click on a key: in or out of its port. */
function clickKey(id: string, s: NonNullable<ReturnType<typeof snapshot.peek>>) {
  const keyId = Number(id.slice(4));
  selected.value = null;
  if (s.plugged?.id === keyId) {
    ejectKey();
  } else if (!s.plugged) {
    plugKey(keyId);
  }
}

/** What a click on the id does; true: it was done, nothing to select. */
function quickAction(id: string, s: ReturnType<typeof snapshot.peek>): boolean {
  // an empty drive bay opens the drive shop, as the 2D bay's region does; any other empty socket is only a place to drop on
  const empty = s?.slots.some((x) => x.id === id && (x.deviceId === null || x.deviceId === '')) === true;
  if (/^sata\d+$/u.test(id) && empty) {
    selected.value = 'bay';
    return true;
  }
  if (empty) {
    selected.value = null;
    return true;
  }
  if (id === 'power' && !(s?.power.tripped === true || s?.phase === 'error')) {
    selected.value = null;
    powerButton();
    return true;
  }
  if (id.startsWith('key:') && s) {
    clickKey(id, s);
    return true;
  }
  if (id.startsWith('switch.')) {
    selected.value = null; // (the small switch on a shelf has no card: its tooltip says it all)
    return true;
  }
  return false;
}

/** The same quick actions as the 2D renderer's click (`Interact.click`): the power button, a key; anything else opens its card. */
const click = (c: Scope, hit: string | null, say: (why: string) => void): void => {
  if (hit === null || hit === '') {
    selected.value = null;
    return;
  }
  // what opens on the server in view
  if (clickServer(c, hit, say)) {
    return;
  }
  // the other PC: the focus goes to it
  const pc = pcOf(hit);
  if (pc !== null) {
    selected.value = null;
    focusMachine(pc);
    return;
  }
  // a server rack, or a device in it: the eye goes to it, and to a server the focus too
  if (flyToGear(c, hit)) {
    selected.value = null;
    const server = serverAt(c, hit);
    if (server !== null && server !== inView.peek()) {
      focusMachine(server);
    }
    return;
  }
  if (clickAir(c, hit)) {
    return;
  }
  // the shut side panel: a click opens the case
  if (hit === 'case.side') {
    c.held.machine?.toggleDoor();
    selected.value = null;
    return;
  }
  const s = snapshot.peek(),
    id = clickedId(hit, s);
  if (quickAction(id, s)) {
    if (id === 'power') {
      c.held.machine?.button?.press(); // (it goes in under the finger, also when the machine cannot start)
    }
    return;
  }
  selected.value = id;
};

/** A tap or a click at the client point `e`: on what the hover names there, a plug near it too (a click picks what a drag then takes out). `toast` says why nothing comes of it. */
export const clickAt = (s: Scope, e: At, { toast }: Pick<Drag3D, 'toast'>): void => {
  click(s, idAt(s, e, { grab: true }), (why) => {
    toast(why, e.clientX, e.clientY);
  });
};
