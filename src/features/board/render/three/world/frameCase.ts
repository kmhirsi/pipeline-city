// The frame's machine (board3d.ts): the side panel open while a drag or the tutorial goes into the case, the machine and the plug hand
// stepped, and the outline (`frameOutline.ts`).
import { highlight } from '@/app/interaction';
import { findById } from '@/core/render/three/pick';
import type { Snapshot } from '@/worker/protocol';
import type { LinkLeds } from '@/features/network/render/jackleds';
import { OUTSIDE } from './consts';
import { besideFrame } from './beside';
import { outlineStep } from './frameOutline';
import { movesStep, shellShut } from './rebuild';
import type { World } from './world';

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
    { machine } = w.held;
  lift.frame(p.dt, partMoves);
  if (machine) {
    const m = machine;
    m.setOpen(
      lift.intoCase ||
        handIn ||
        (partMoves && !shellShut(w)) ||
        highlight.peek().some((id) => !OUTSIDE.has(id) && !id.startsWith('key:') && findById(m.root, id) !== null),
      lift.busy || handIn || partMoves,
    );
  }
  machine?.frame(s, { dt: p.dt, net: p.net });
  besideFrame(w.held, p.dt);
  hand.frame(p.dt, w.stage.near, w.held.moves.pace);
  w.hands.helpers.frame(p.dt, w.stage.near, w.held.moves.pace);
  // the socket the dragged part would go in glows, as on Build my PC's stage
  marker.over(lift.socket, machine?.doorOpen === true ? s : null);
  marker.pulse(performance.now(), w.stage.renderer.toneMappingExposure);
  outlineStep(w, partMoves);
};
