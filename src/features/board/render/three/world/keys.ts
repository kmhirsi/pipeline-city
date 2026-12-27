/* oxlint-disable import/max-dependencies -- a key for each place and each overlay of the world */
// The game's keys in the 3D world (board3d.ts): F the die, G the graphics card, B the board, R or Home the room, K the server racks, N P A E the lenses, S the Status overlay, O the case's door.
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { toggleStatusOverlay } from '@/app/statusOverlay';
import { snapshot } from '@/app/store';
import { netLensReady } from '@/features/network/render/netvis';
import { cancelFlight, flyToBoard, flyToCpu, flyToGpu, flyToRoom } from './flights';
import { nextRackView } from './rackview';
import { listenEsc, serverKey } from './serverhands';
import { serverInView } from './serverview';
import type { Drag3D } from './types';
import { listenWalk } from './walk';
import type { Scope } from './world';

/** The N key: the network lens, once there is a network to light (a lens that is on can always be turned off). */
const toggleNetLens = (): void => {
  const s = snapshot.peek();
  if (networkLens.value || (s && netLensReady(s))) {
    networkLens.value = !networkLens.value;
  }
};

/** The keys that show a place in the PC in view. */
const FOR_PC = new Set(['f', 'g', 'b', 'o']);

/** Says in the middle of the view why a key does nothing. */
const sayBy =
  ({ stage: { canvas } }: Scope, lift: Pick<Drag3D, 'toast'>) =>
  (why: string): void => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    lift.toast(why, left + width / 2, top + height / 2);
  };

/** The view's keys: they cut a flight and leave the overview. */
const viewKey = (s: Scope, k: string, lift: Pick<Drag3D, 'toast'>): void => {
  cancelFlight(s);
  s.cam.atOverview = false;
  if (FOR_PC.has(k) && serverInView()) {
    serverKey(s, k, sayBy(s, lift)); // (the board, the chips and the door are the server's then)
  } else if (k === 'f') {
    flyToCpu(s);
  } else if (k === 'g') {
    flyToGpu(s);
  } else if (k === 'b') {
    flyToBoard(s);
  } else if (k === 'r' || k === 'home') {
    flyToRoom(s);
  } else if (k === 'p') {
    powerLens.value = !powerLens.value;
  } else if (k === 'a') {
    airflowLens.value = !airflowLens.value;
  } else if (k === 'o') {
    s.held.machine?.toggleDoor();
  }
};

/** The keys, on the window; the walk's too. */
export function listenKeys(s: Scope, lift: Pick<Drag3D, 'toast'>): void {
  const onKey = (e: KeyboardEvent): void => {
    if (s.cam.menu) {
      return;
    } // the main menu's room is a picture: no keys, no pointer
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    const k = e.key.toLowerCase();
    // (the Status overlay leaves the view as it is; Ctrl+S is the browser's)
    if (k === 's') {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        toggleStatusOverlay();
      }
      return;
    }
    // (the performance lens too leaves the view as it is: a flight goes on; Ctrl+E is the browser's)
    if (k === 'e') {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        performanceLens.value = !performanceLens.value;
      }
      return;
    }
    // (the network lens frames its path from the overview itself: it must find the view as the player left it)
    if (k === 'n') {
      toggleNetLens();
      return;
    }
    // (without a rack it does nothing: the view stays as it is)
    if (k === 'k') {
      nextRackView(s);
      return;
    }
    viewKey(s, k, lift);
  };
  globalThis.addEventListener('keydown', onKey);
  listenEsc(s);
  listenWalk(s);
}
