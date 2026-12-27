// Which model a part shows (docs/render/rack.md "The cost"): plain and merged at rest, its own with the dies once the camera is near.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { seenZoom } from '@/core/render/lod/lod';
import { screenPx } from '@/core/render/three/artlod';

/** The view: its camera, and its height in pixels. */
export interface View {
  cam: threeTypes.PerspectiveCamera;
  H: number;
}
/** Hears of models that are new and do not draw yet, so that their programs link ahead. What it returns says whether they have. */
export type Prepare = (roots: readonly threeTypes.Object3D[]) => () => boolean;

/** It stays near until the zoom is this share of the one that made it so. */
const HOLD = 0.85;
const AT = new Vector3();

/** Is the camera near a part: the zoom at the nearest point of its box (screen pixels per unit), against `from`. */
export class Near {
  on = false;

  /** `box`: the part at rest, in the frame of `frame`. */
  constructor(
    private readonly frame: threeTypes.Object3D,
    private readonly box: Box3,
    private readonly from: number,
  ) {}

  see({ cam, H }: View): boolean {
    this.frame.worldToLocal(AT.copy(cam.position));
    this.on = screenPx(this.box.distanceToPoint(AT), cam.fov, H) > this.from * (this.on ? HOLD : 1);
    return this.on;
  }
}

/** The zoom at the middle of `o` (screen pixels per unit), less toward the edge of the picture, as the PC's reveals read it (`machine/lod.ts`). */
export function zoomSeen({ cam, H }: View, o: threeTypes.Object3D): number {
  o.getWorldPosition(AT);
  const px = screenPx(cam.position.distanceTo(AT), cam.fov, H),
    p = AT.project(cam);
  return seenZoom(px, p.z > 1 ? 0 : Math.max(0, 1 - Math.hypot(p.x, p.y) / 1.2));
}

/** The box of a part in the frame of `frame`, both as they stand now. */
export function boxIn(frame: threeTypes.Object3D, part: threeTypes.Object3D): Box3 {
  frame.updateWorldMatrix(true, true);
  part.updateWorldMatrix(true, true);
  return new Box3().setFromObject(part).applyMatrix4(frame.matrixWorld.clone().invert());
}
