// The frame's outline (board3d.ts): round the hovered, the selected and the tutorial's parts, and the sockets a drag can go in.
import { hover, selected } from '@/app/hover';
import { highlight } from '@/app/interaction';
import { pcOf } from '@/app/pcId';
import { findById, ownerOf } from '@/core/render/three/pick';
import { outlinedNow } from '../partmotion';
import { real, roots } from './anchors';
import type { World } from './world';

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
    if (pcOf(id) === w.held.other?.id) {
      picked.push(...w.held.other.m.caseRoots);
    }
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
