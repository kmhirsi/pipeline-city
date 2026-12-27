// The laptop's plan (pure): the switch that puts it in the room, its sizes in millimetres, its place on the desk, and the view its screen is read
// from. The machine is our own: a thin 14 inch one with no maker, its sizes those of its class (docs/3D_STYLE.md "The laptop").
import type { OrbitView } from '@/core/render/three/camera';
import { MM } from '../propUnits';
import type * as propTypes from '../propUnits';
import { LAPTOP_AT } from '../roomplan';

/**
 * The laptop is in the room. Off until its business screens exist: with it off nothing of it is built and the desk is as it was. The dev server also
 * shows it with `?laptop` in the address.
 */
const LAPTOP = { on: false };

/** Is the laptop in the room? */
export const laptopOn = (search = typeof location === 'undefined' ? '' : location.search): boolean =>
  LAPTOP.on || (import.meta.env.DEV && new URLSearchParams(search).has('laptop'));

/** The hover id of the laptop. */
export const LAPTOP_ID = 'laptop';

/** The body (16 mm with its lid shut, as a real one of its class): how wide and deep it is, the radius of its corners, its feet, and its deck's height over the desk. */
export const BODY = { w: 312, d: 218, r: 12, foot: 1.2, deck: 11.8 } as const;
/** The hinge's axis over the desk and from the body's middle, and its barrel. */
export const HINGE = { y: 12.3, z: -103.5, r: 4.4, w: 236 } as const;
/** The lid from the hinge up (`h`) and its thickness, its front face `front` behind the axis's plane, the metal rim round its glass. */
export const LID = { w: 312, h: 211, foot: 1.5, r: 11, front: -1.6, t: 4, rim: 1.3 } as const;
/** How far the lid leans back from upright (rad): it stands open at 110 degrees. */
export const LEAN = 0.35;
/** The picture: 14 inches across, 16:10, its bottom edge this far up the lid. */
export const PANEL = { w: 301.6, h: 188.5, up: 15 } as const;
/** The key well: its middle (z), its size and its depth. */
export const WELL = { z: -40.5, w: 277, d: 105.5, h: 1.6 } as const;
/** The trackpad: its middle (z) and its size. */
export const PAD = { z: 61, w: 130, d: 82, r: 5 } as const;

/** How far a key's top stands over the deck. */
export const KEY_TOP = 0.15;
/** The back port of each side (the east one takes the charger): its middle over the desk and along the side. */
export const PORT = { y: 8.9, z: -82 } as const;

/** Where the laptop stands: the middle of its body on the desk's top, turned `yaw` toward the chair before the monitor. */
export interface LaptopSpot extends propTypes.DeskSpot {
  yaw: number;
}

/** The laptop's spot in a room whose monitor's middle is at `monitor` (x): `LAPTOP_AT` in `roomplan.ts`. */
export const laptopSpot = (monitor: number, deskY: number): LaptopSpot => ({
  x: monitor + LAPTOP_AT.dx,
  deskY,
  z: LAPTOP_AT.z,
  yaw: LAPTOP_AT.turn,
});

/** A point of the lid (millimetres: `x` east, `u` up the lid from the hinge, `n` out of its face) in the laptop's frame (millimetres, y up from the desk). */
export const onLid = (x: number, u: number, n: number): [number, number, number] => [
  x,
  HINGE.y + u * Math.cos(LEAN) + n * Math.sin(LEAN),
  HINGE.z - u * Math.sin(LEAN) + n * Math.cos(LEAN),
];

/** The middle of the picture in the world. */
export function screenAt({ x, deskY, z, yaw }: LaptopSpot): { x: number; y: number; z: number } {
  const [, y, out] = onLid(0, PANEL.up + PANEL.h / 2, LID.front);
  return { x: x + out * MM * Math.sin(yaw), y: -deskY + y * MM, z: z + out * MM * Math.cos(yaw) };
}

/** The window that shows the lid head on: its middle and its size in world units, and the angles it is seen at. */
export const lidWindow = (
  s: LaptopSpot,
): { x: number; y: number; z: number; w: number; h: number; yaw: number; pitch: number } => ({
  ...screenAt(s),
  w: LID.w * MM,
  h: LID.h * MM,
  yaw: s.yaw,
  pitch: LEAN,
});

/** The screen wakes for an eye this near (world units: about a metre) that looks this straight at it (rad). */
const WAKE_AT = 20_000,
  WAKE_ANGLE = 0.35;

/** Does the view look at the laptop's screen from near? */
export function atScreen(s: LaptopSpot, v: OrbitView): boolean {
  const c = screenAt(s),
    far = v.height / (2 * Math.tan((v.fov * Math.PI) / 360)),
    flat = Math.cos(v.pitch);
  // (from the target back to the eye)
  const back = [Math.sin(v.yaw) * flat, Math.sin(v.pitch), Math.cos(v.yaw) * flat] as const;
  const to = [v.x + far * back[0] - c.x, v.y + far * back[1] - c.y, v.z + far * back[2] - c.z] as const,
    away = Math.hypot(...to);
  return away < WAKE_AT && to[0] * back[0] + to[1] * back[1] + to[2] * back[2] > away * Math.cos(WAKE_ANGLE);
}
