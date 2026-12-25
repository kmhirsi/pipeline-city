// What lies under the pointer (board3d.ts): the surface a zoom and a pan go at, the id a hover or a click finds, and a loose or seated plug
// within a thumb's reach.
import type { Vector3 } from 'three';
import { INERT_REGIONS } from '@/app/hover';
import { snapshot } from '@/app/store';
import { idOf, pick, pickPoint } from '@/core/render/three/pick';
import { eyeRoom } from '@/features/room/render/three/roomplan';
import { TARGET_Z0 } from './consts';
import { ndc, roots } from './anchors';
import type { Scope } from './world';
import type { At } from './types';

/**
 * The surface under a client point (world), if a target may lie there (not on a wall or the floor, not out of the window): a zoom and a pan go at its depth.
 * The shut side panel is glass, and the plate that takes a click on it (`case.side`) is no surface: the ray goes through it to the board, so a zoom and a pan
 * take hold of what is seen (at the plate's depth the board would move slower than the pointer, and a zoom would stop at the glass).
 */
export const anchor = (s: Scope, e: At): Vector3 | null => {
  const p = pickPoint(roots(s), s.stage.camera, { ...ndc(s, e), skip: (o) => idOf(o) === 'case.side' }),
    r = eyeRoom();
  return p && p.z >= TARGET_Z0 && p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1 ? p : null;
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
