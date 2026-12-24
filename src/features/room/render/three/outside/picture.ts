// The city's picture (`view.ts`): its supersampled target, and the camera outside that draws it.
import { HalfFloatType, Quaternion, Vector3, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { toOutside, M, VIEW_TURN } from './plan';
import type { Crop } from './windowbox';

/** The picture's size in its target, its pixels per screen pixel each way, and its samples. */
export interface PictureSize {
  rw: number;
  rh: number;
  ss: number;
  ms: number;
}

/**
 * The picture of the window's box (`crop`, the frame's pixels) at `ss` pixels a frame pixel each way and `ms` samples. Whole pixels: at a
 * scale between the whole ones the picture is a part of a pixel larger than the box, on its right and under it.
 */
export const sizeOf = (crop: Crop, ss: number, ms: number): PictureSize => ({
  rw: Math.ceil((crop.rr - crop.rx) * ss),
  rh: Math.ceil((crop.rb - crop.ry) * ss),
  ss,
  ms,
});

/** A target grows by whole steps of this many pixels: a zoom toward the window widens its box every frame, and a new target each frame is a hitch. */
export const GROW = 256;
const stepUp = (px: number): number => Math.ceil(px / GROW) * GROW;

export class CityPicture {
  target: WebGLRenderTarget | null = null;
  private ss = 1;

  /**
   * The target for a picture of this size: within one scale it only grows, and by whole steps (`GROW`), so a flight does not make a new one
   * each frame; a change of scale (the `flat` toggle) takes the size it needs, and frees the old.
   */
  fit({ rw, rh, ss, ms }: PictureSize): WebGLRenderTarget {
    const t = this.target;
    if (t && this.ss === ss && t.width >= rw && t.height >= rh && t.samples === ms) {
      return t;
    }
    const same = t && this.ss === ss ? t : null;
    const w = Math.max(stepUp(rw), same?.width ?? 0),
      h = Math.max(stepUp(rh), same?.height ?? 0);
    t?.dispose();
    // (nothing reads the picture's depth after its draw: without this the resolve copies the depth of the whole target on each repaint)
    const next = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: ms, resolveDepthBuffer: false });
    this.target = next;
    this.ss = ss;
    return next;
  }

  dispose(): void {
    this.target?.dispose();
  }
}

export interface Aim {
  /** The room's camera. */
  camera: threeTypes.PerspectiveCamera;
  /** The window's nearest corner from it (room units). */
  nearest: number;
  fw: number;
  fh: number;
  crop: Crop;
  size: PictureSize;
}

/** The building's turn from the grid (`VIEW_TURN`), as a turn of the camera. */
const TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -VIEW_TURN);

/** The camera outside: the room camera's place in metres, its turn with the building's, its lens, cropped to the box. */
export function aimCamera(c: threeTypes.PerspectiveCamera, { camera, nearest, fw, fh, crop, size }: Aim): void {
  const wp = camera.getWorldPosition(new Vector3()),
    { rw, rh, ss } = size;
  c.position.set(...toOutside(wp.x, wp.y, wp.z));
  camera.getWorldQuaternion(c.quaternion).premultiply(TURN);
  c.fov = camera.fov;
  c.aspect = camera.aspect;
  c.zoom = camera.zoom;
  c.near = Math.min(100, Math.max(0.03, (nearest / M) * 0.95));
  c.far = 20_000;
  c.setViewOffset(fw * ss, fh * ss, crop.rx * ss, crop.ry * ss, rw, rh);
  c.updateMatrixWorld();
}
