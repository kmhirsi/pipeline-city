// The bridge from the HTML UI to the 3D world (docs/render/interact.md). The 3D renderer (`board3d.ts`) registers its
// anchors and flights with `setWorldAnchors`. Until then no id has a screen rectangle and no flight starts.
import type { Box3 } from 'three';
import type { FlyOpts } from '@/core/render/camera';

/** Screen rectangle of a world object, for popups and tutorial pointers (see `anchorOf`). */
export interface Anchor {
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
}
/** The world as the 3D renderer answers for it (`board3d.ts`): the same anchors and flights, from its own scene and camera. */
export interface WorldAnchors {
  anchorsOf: (id: string) => Anchor[];
  /** Is there such an object, wherever the camera looks (one behind the eye has no rectangle, and a flight still finds it)? */
  has: (id: string) => boolean;
  flyTo: (id: string, opts: FlyOpts) => boolean;
  /** Is the camera at the room view, or on its way there (the world's `cam.atOverview`)? */
  atRoom: () => boolean;
  /** The box of an object in the world (null: no such object). It takes a search of the scene: keep it, and ask `rectOf` on each frame. */
  boxOf: (id: string) => Box3 | null;
  /** Where a box of the world is on screen now, in client px; null behind the eye. */
  rectOf: (box: Box3) => Anchor | null;
}
let world3d: WorldAnchors | null = null;
export function setWorldAnchors(w: WorldAnchors | null): void {
  world3d = w;
}

/** Every screen rectangle of a world id: for a loose cable its plug, then the sockets that take it. */
function anchorsOf(id: string): Anchor[] {
  return world3d ? world3d.anchorsOf(id) : [];
}

/**
 * Live screen rectangle of a world id (any id in the render/interact.md table: slot ids, device ids, `psu`, `monitor`, `case`,
 * `bay`, `power`, `usb`, `tray`, `held`, `os`, `vrm`, `key:<id>`, `cable.*`, `chipset`, `board`). Client px (relative to
 * the viewport, canvas offset included). Same rects as hit testing. `visible` is false when the rect does not meet the
 * free area, or when the far-zoom exterior hides it. Returns null for unknown ids and inventory ids.
 * Recompute when `cameraRev` (src/app/interaction.ts) changes.
 */
export function anchorOf(id: string): Anchor | null {
  return anchorsOf(id)[0] ?? null;
}

/**
 * Fly the camera to a world object by id (any id listed in docs/render/interact.md: slot ids, device ids, 'key:<id>',
 * 'tray', 'usb', 'power', 'monitor', 'psu', 'chipset', 'board', 'cable.atx|cpu|video'). Unknown ids do nothing.
 * Returns whether the id was found (synchronously; `opts.onDone(false)` is then called too). Defaults and the
 * `onDone` contract are in docs/render/interact.md ("Flights"). A press, wheel, pinch or another flight cancels it.
 */
export function flyTo(id: string, opts: FlyOpts = {}): boolean {
  if (world3d) {
    return world3d.flyTo(id, opts);
  }
  opts.onDone?.(false);
  return false;
}

/**
 * Is the camera at the room view, or on its way there? True from a flight to the room until a press, a wheel, a pinch or another flight.
 * On a phone the room view frames the machine as closely as the case view does, so the size on screen cannot tell the two apart.
 */
export function atRoom(): boolean {
  return world3d?.atRoom() ?? false;
}

/** `WorldAnchors.boxOf` and `rectOf`: for what follows many objects on every frame (the Performance overlay). */
export const boxOf = (id: string): Box3 | null => world3d?.boxOf(id) ?? null;
export const rectOf = (box: Box3): Anchor | null => world3d?.rectOf(box) ?? null;

/** Does the world currently have an object with this id (so `flyTo` / `highlight` can find it)? */
export function hasTarget(id: string): boolean {
  return world3d?.has(id) ?? false;
}
