// What lies under the pointer (board3d.ts): the surface a zoom and a pan go at, the id a hover or a click finds, and a loose or seated plug
// within a thumb's reach.
import type { Vector3 } from 'three';
import { INERT_REGIONS } from '@/app/hover';
import { snapshot } from '@/app/store';
import { idOf, pick, pickSurface } from '@/core/render/three/pick';
import { TARGET_Z0 } from './consts';
import { ndc, roots } from './anchors';
import type { Scope } from './world';
import type { At, Object3D } from './types';

/** What the player's hand takes hold of: the surface's point (null: nothing of the room is there, the view is out of the window), and whether it is the machine's (`firm`). */
interface Hold {
  p: Vector3 | null;
  firm: boolean;
}

/**
 * The surface under a client point (world): a zoom, a pan and a turn go by it. The shut side panel is glass, and the plate that takes a click on it (`case.side`) is no
 * surface: the ray goes through it to the board, so they take hold of what is seen (at the plate's depth the board would move slower than the pointer, and a zoom would
 * stop at the glass).
 */
export const surfaceAt = (s: Scope, e: At): Hold => {
  const h = pickSurface(roots(s), s.stage.camera, { ...ndc(s, e), skip: (o) => idOf(o) === 'case.side' });
  if (!h || h.point.z < TARGET_Z0) {
    return { p: null, firm: false };
  }
  let o: Object3D | null = h.object;
  while (o?.parent && o !== s.held.machine?.root) {
    o = o.parent;
  }
  return { p: h.point, firm: s.held.machine !== null && o === s.held.machine.root };
};

/** The cable a client point means when a press there may take it (`PlugFinder`, shared with Build my PC's stage). `top`: the id the ray meets. */
const cableAt = (s: Scope, e: At, top: string | null): string | null =>
  s.grip.plugs.cableAt(
    {
      machine: s.held.machine,
      cables: snapshot.peek()?.cables ?? [],
      camera: s.stage.camera,
      canvas: s.stage.canvas,
      key: s.cam.revKey,
    },
    { x: e.clientX, y: e.clientY },
    top,
  );

/** The id under a client point; `raw`: the backdrops too (the board, the case), which hover nothing but take a dropped plug; `grab`: a plug near it wins. */
export const idAt = (s: Scope, e: At, how: { raw?: boolean; grab?: boolean } = {}): string | null => {
  const { raw = false, grab = false } = how,
    { nx, ny } = ndc(s, e),
    hit =
      s.live.chips.hitAt(s.stage.camera, s.stage.H, { x: nx, y: ny }) ??
      idOf(pick(roots(s), s.stage.camera, { nx, ny })),
    id = s.held.machine ? s.held.machine.pickId(hit) : hit;
  // (not for a drop's raw id)
  const cable = grab && !raw ? cableAt(s, e, id ?? null) : null;
  if (cable !== null) {
    return `cable.${cable}`;
  }
  return id !== null && id !== undefined && id !== '' && (raw || !INERT_REGIONS.has(id)) ? id : null;
};
