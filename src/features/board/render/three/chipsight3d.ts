// How much of a live face the camera sees each frame (chips3d.ts), read in the face's own frame: a card may still be turning.
import { DEVICE_LOD, deviceLod, dieShow, seenZoom, smooth } from '@/core/render/lod/lod';
import type * as lodTypes from '@/core/render/lod/lod';
import { shown } from '@/core/render/three/artlod';
import type * as artlodTypes from '@/core/render/three/artlod';
import type { Face } from './chipface3d';
import { frameOf, viewOn } from './chipview3d';
import type * as viewTypes from './chipview3d';

/** The view when the camera looks past the plane: everything is in it. */
export const EVERYWHERE: lodTypes.LodRect = { x: -1e7, y: -1e7, w: 2e7, h: 2e7 };

export interface DieSight {
  zoom: number;
  seen: number;
  view: lodTypes.LodRect;
  /** How much of the die shows: the lid's fade over the die view's band. */
  alpha: number;
}

/** The die of plan `plan` on the face `f`. */
export function dieSight({ cam, H }: viewTypes.Eye, f: Face, plan: artlodTypes.Rect): DieSight {
  const v = viewOn(cam, H, { z: f.z, inv: frameOf(f.parent) }),
    view = v.rect ?? EVERYWHERE,
    p = deviceLod(plan, view),
    seen = seenZoom(v.zoom, p.focus);
  return { zoom: v.zoom, seen, view, alpha: p.onScreen ? dieShow(seen, plan.w) : 0 };
}

/** A die view's sight (a network card's, the router's), which draws only while its die shows. */
export function viewSight(
  eye: viewTypes.Eye,
  f: Face,
): { alpha: number; zoom: number; view: lodTypes.LodRect; shown: boolean } {
  const { zoom, view, alpha } = dieSight(eye, f, f.rect);
  return { alpha, zoom, view, shown: alpha > 0.01 && shown(f.parent) };
}

/** How much of a card's lit copper shows (0 to 1): it comes in over the zoom `band` (the network card's parts band by default), once the card stands under `parent` at depth `z`. */
export function traceSight(
  { cam, H }: viewTypes.Eye,
  f: Pick<Face, 'parent' | 'z'> & { band?: readonly [number, number] | undefined },
): number {
  const [lo, hi] = f.band ?? DEVICE_LOD.nic.parts;
  return shown(f.parent) ? smooth(lo, hi, viewOn(cam, H, { z: f.z, inv: frameOf(f.parent) }).zoom) : 0;
}
