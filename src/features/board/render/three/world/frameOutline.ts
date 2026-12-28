/* oxlint-disable import/max-dependencies -- the outline goes round parts, machines, far PCs and what a drag can go in */
// The frame's outline (board3d.ts): round the hovered, the selected and the tutorial's parts, and the sockets a drag can go in.
import { hover, selected } from '@/app/hover';
import { highlight } from '@/app/interaction';
import { pcOf } from '@/app/pcId';
import { ownerOf } from '@/core/render/three/pick';
import { outlinedNow } from '../partmotion';
import { objOf, real } from './anchors';
import { caseRootsOf } from './far';
import type { Machine3D } from '../machine3d';
import { stillOf } from './pcs';
import { namedMachine } from './serverview';
import type { World } from './world';

/** The machine of the PC `id`, when it is one to go to: a PC beside, and while a server is in view the PC in focus. */
function caseOfPc({ held }: World, id: number | null): Machine3D | null {
  if (id === held.focus && !namedMachine(held)) {
    return held.machine;
  }
  return stillOf(held, id)?.m ?? null;
}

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
    const pc = caseOfPc(w, pcOf(id));
    picked.push(...(pc ? caseRootsOf(w.held, pc) : []));
    const o = objOf(w, real(w, id)),
      owner = o && ownerOf(o);
    if (owner) {
      picked.push(owner);
    }
  }
  w.stage.post.setOutlined(picked);
  const ok = [...ids].join('|');
  if (ok !== w.clock.outlineKey) {
    w.clock.outlineKey = ok;
    w.stage.demand.ask();
  }
};
