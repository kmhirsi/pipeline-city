/* oxlint-disable import/max-dependencies -- the machine, the plug hand and the outline of one frame */
// The frame's machine (board3d.ts): the side panel open while a drag or the tutorial goes into the case, the machine and the plug hand
// stepped, and the outline (`frameOutline.ts`).
import { highlight } from '@/app/interaction';
import type { Snapshot } from '@/worker/protocol';
import type { LinkLeds } from '@/features/network/render/jackleds';
import { besideFrame } from './beside';
import { outlineStep } from './frameOutline';
import { inCase } from './panel';
import { ROUTER_SPOT } from '../../layout/layout';
import { atDesk } from './pcs';
import { placesStep } from './placehand';
import { movesStep, shellShut } from './rebuild';
import { serverInView } from './serverview';
import type { World } from './world';

/** How far out of the wall the light over the router's place stands: the middle of its shelf. */
const SHELF_Z = 850;

/** The router's empty place on its shelf glows while a router is dragged or the tutorial asks for one. */
const shelfStep = (w: World): void => {
  const { shelfMarker, lift } = w.hands,
    lit = w.held.room?.routerSpot.visible === true && [...highlight.peek(), ...lift.targets()].includes('router');
  atDesk(w.held, () => {
    shelfMarker.show(lit ? ROUTER_SPOT : undefined, SHELF_Z);
  });
  shelfMarker.pulse(performance.now(), w.stage.renderer.toneMappingExposure);
};

/**
 * A drag into the case, or a tutorial target inside it, opens its side panel from any distance (a key, a desk cable or the outside do not)
 * (a plug the hand still slides in or lets fall keeps it open too). Then the machine and the hand take their step.
 */
export const caseStep = (w: World, s: Snapshot | null, p: { dt: number; net: ReturnType<LinkLeds['step']> }): void => {
  const { hand, lift, marker } = w.hands,
    handIn = hand.insideCase;
  // the parts that go in and come out take their step (`partplay.ts`); once the ones on their way out are out, the machine follows the snapshot
  // (a part on its way holds the panel open, as a step of a Build my PC job does)
  const partMoves = movesStep(w, p.dt),
    { machine, racks } = w.held;
  lift.frame(p.dt, partMoves || racks.hands?.moving === true);
  if (machine) {
    const m = machine;
    // (a part for a server in its rack is none for the case)
    m.setOpen(
      (lift.intoCase && serverInView() === null) ||
        handIn ||
        (partMoves && !shellShut(w)) ||
        highlight.peek().some((id) => inCase(w, id)),
      lift.busy || handIn || partMoves,
    );
  }
  machine?.frame(s, { dt: p.dt, net: p.net });
  besideFrame(w.held, p.dt);
  hand.frame(p.dt, w.stage.near, w.held.moves.pace);
  w.hands.helpers.frame(p.dt, w.stage.near, w.held.moves.pace);
  // the socket the dragged part would go in glows, as on Build my PC's stage
  marker.over(serverInView() ? null : lift.socket, machine?.doorOpen === true ? s : null);
  marker.pulse(performance.now(), w.stage.renderer.toneMappingExposure);
  shelfStep(w);
  placesStep(w, w.hands.places, p.dt);
  outlineStep(w, partMoves);
};
