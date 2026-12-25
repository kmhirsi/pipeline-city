// The world's hands (board3d.ts): the plug hand and the drag, the pad, the tutorial's cues, and the anchors and flights the tutorial and the
// cards use (the same contract as the 2D renderer: `anchorOf`, `flyTo` in board.ts).
import { setPartDragHandler } from '@/core/ui/worldDrag';
import { setWorldAnchors } from '../../board';
import { Cues3D } from '../cues3d';
import { anchorsOf, boxesOf, screenBox } from './anchors';
import { flyToId } from './flyToId';
import { newHands } from './lift';
import { openPointers } from './pointers';
import type { Hands, Scope } from './world';

/** The hands, wired in the order the boot made them. */
export function openHands(s: Scope): Hands {
  const own = newHands(s),
    { lift } = own;
  setPartDragHandler((invId, e) => {
    lift.beginPart(invId, e);
  });
  const pointers = openPointers(s, lift);
  const cues = new Cues3D((id) => anchorsOf(s, id));
  setWorldAnchors({
    anchorsOf: (id) => anchorsOf(s, id),
    has: (id) => boxesOf(s, id).some((b) => !b.isEmpty()),
    flyTo: (id, o) => flyToId(s, id, o),
    atRoom: () => s.cam.atOverview,
    boxOf: (id) => boxesOf(s, id)[0] ?? null,
    rectOf: (b) => screenBox(s, b),
  });
  return { ...own, cues, pointers };
}
