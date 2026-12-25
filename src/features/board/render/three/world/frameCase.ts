// The frame's machine (board3d.ts): the side panel open while a drag or the tutorial goes into the case, the machine and the plug hand
// stepped, and the outline round the hovered, the selected and the tutorial's parts.
import { hover, selected } from '@/app/hover';
import { highlight } from '@/app/interaction';
import { findById, ownerOf } from '@/core/render/three/pick';
import type { Snapshot } from '@/worker/protocol';
import type { LinkLeds } from '@/features/network/render/jackleds';
import { outlinedNow } from '../partmotion';
import { real, roots } from './anchors';
import { OUTSIDE } from './consts';
import { movesStep } from './rebuild';
import type { World } from './world';

/**
 * A drag into the case, or a tutorial target inside it, opens its side panel from any distance (a key, a desk cable or the outside do not)
 * (a plug the hand still slides in or lets fall keeps it open too). Then the machine and the hand take their step.
 */
export const caseStep = (
  w: World,
  s: Snapshot | null,
  p: { dt: number; net: ReturnType<LinkLeds['step']> },
): boolean => {
  const { hand, lift, marker } = w.hands,
    handIn = hand.insideCase;
  // the parts that go in and come out take their step (`partplay.ts`); once the ones on their way out are out, the machine follows the snapshot
  // (a part on its way holds the panel open, as a step of a Build my PC job does)
  const partMoves = movesStep(w, p.dt),
    { machine } = w.held;
  if (machine) {
    const m = machine;
    m.setOpen(
      lift.intoCase ||
        handIn ||
        partMoves ||
        highlight.peek().some((id) => !OUTSIDE.has(id) && !id.startsWith('key:') && findById(m.root, id) !== null),
      lift.busy || handIn || partMoves,
    );
  }
  machine?.frame(s, { dt: p.dt, net: p.net });
  hand.frame(p.dt, w.stage.camera, w.held.moves.pace);
  // the socket the dragged part would go in glows, as on Build my PC's stage
  marker.over(lift.socket, machine?.doorOpen === true ? s : null);
  marker.pulse(performance.now(), w.stage.renderer.toneMappingExposure);
  return partMoves;
};

/** The outline: the hovered part, the selected one and the tutorial's targets; none while a part moves (`moving`), as on Build my PC's stage. */
export const outlineStep = (w: World, moving: boolean): void => {
  const ids = new Set(
    outlinedNow(moving, () => [
      hover.peek()?.id,
      selected.peek(),
      ...highlight.peek(),
      ...w.hands.lift.targets(),
    ]).filter((x): x is string => x !== null && x !== undefined && x !== ''),
  );
  const picked: NonNullable<ReturnType<typeof ownerOf>>[] = [];
  for (const id of ids) {
    for (const r of roots(w)) {
      const o = findById(r, real(w, id));
      if (o) {
        const owner = ownerOf(o);
        if (owner) {
          picked.push(owner);
        }
        break;
      }
    }
  }
  w.stage.post.setOutlined(picked);
  const ok = [...ids].join('|');
  if (ok !== w.clock.outlineKey) {
    w.clock.outlineKey = ok;
    w.stage.demand.ask();
  }
};
