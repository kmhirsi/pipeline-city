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

// (its depth is never copied out of the samples: that copy holds the driver. How far a point is stands in the alpha, `away.ts`)
const targetOf = (w: number, h: number, ms: number): WebGLRenderTarget =>
  new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: ms, resolveDepthBuffer: false });

export class CityPicture {
  target: WebGLRenderTarget | null = null;
  /** Without samples: the target the next picture is drawn into, in turn with the first. */
  private next: WebGLRenderTarget | null = null;
  private ss = 1;

  /**
   * The target for a picture of this size: within one scale it only grows, and by whole steps (`GROW`), so a flight does not make a new one
   * each frame; a change of scale (the `flat` toggle) takes the size it needs, and frees the old. `spare`: pixels it has over the picture each
   * way, for the margin of a moving eye's (`MARGINS` in `cityflow.ts`).
   */
  fit(size: PictureSize, spare = 0): WebGLRenderTarget {
    const { ss, ms } = size,
      rw = size.rw + spare,
      rh = size.rh + spare,
      t = this.target;
    if (t && this.ss === ss && t.width >= rw && t.height >= rh && t.samples === ms) {
      return t;
    }
    const same = t && this.ss === ss ? t : null;
    const w = Math.max(stepUp(rw), same?.width ?? 0),
      h = Math.max(stepUp(rh), same?.height ?? 0);
    this.drop();
    this.target = targetOf(w, h, ms);
    this.ss = ss;
    return this.target;
  }

  /**
   * The target to draw the next picture into over some frames while the window still shows the last one; null when `fit` would make a new one.
   * With samples it is the same target: the window reads its texture, which the samples reach only at the end (`cityflow.ts`). Without, a
   * second one.
   */
  under({ rw, rh, ss, ms }: PictureSize): WebGLRenderTarget | null {
    const t = this.target;
    if (!t || this.ss !== ss || t.width < rw || t.height < rh || t.samples !== ms) {
      return null;
    }
    if (ms > 0) {
      return t;
    }
    this.next ??= targetOf(t.width, t.height, ms);
    return this.next;
  }

  /** `t` (from `under`) holds a whole picture: it is the target now. */
  finish(t: WebGLRenderTarget): void {
    if (t !== this.target) {
      this.next = this.target;
      this.target = t;
    }
  }

  private drop(): void {
    this.target?.dispose();
    this.next?.dispose();
    this.next = null;
  }

  dispose(): void {
    this.drop();
    this.target = null;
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

/** Puts the camera outside: the room camera's place in metres, its turn with the building's. */
export function poseOutside(c: threeTypes.PerspectiveCamera, camera: threeTypes.PerspectiveCamera): void {
  const wp = camera.getWorldPosition(new Vector3());
  c.position.set(...toOutside(wp.x, wp.y, wp.z));
  camera.getWorldQuaternion(c.quaternion).premultiply(TURN);
  c.updateMatrixWorld();
}

/** The camera outside at the room camera's place, with its lens, cropped to the box. */
export function aimCamera(c: threeTypes.PerspectiveCamera, { camera, nearest, fw, fh, crop, size }: Aim): void {
  const { rw, rh, ss } = size;
  poseOutside(c, camera);
  c.fov = camera.fov;
  c.aspect = camera.aspect;
  c.zoom = camera.zoom;
  c.near = Math.min(100, Math.max(0.03, (nearest / M) * 0.95));
  c.far = 20_000;
  c.setViewOffset(fw * ss, fh * ss, crop.rx * ss, crop.ry * ss, rw, rh);
  c.updateMatrixWorld();
}
