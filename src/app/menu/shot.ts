// The main menu's picture: where the camera stands in the room, and the hour it is composed for. The stills of the page's first frame are taken from here
// (`tools/menu-stills.mjs`), and the live room behind the menu is seen from here (`world/view.ts`), so the one lies on the other at every window size.
import type { OrbitView } from '@/core/render/three/camera';

/** Where the eye stands (world, y up, for the full tower's desk), how it looks, and its lens: the height it sees is fixed, so a wider window only shows more at the sides. */
interface Stand {
  eye: readonly [number, number, number];
  yaw: number;
  pitch: number;
  fov: number;
}

/** `wide`: the PC in front of the city, and the plain wall east of the window for the menu. `tall`, for a phone: the PC at the foot, and the night sky over it. */
export const SHOTS: Record<'wide' | 'tall', Stand> = {
  wide: { eye: [17_000, 5600, 47_000], yaw: 0.25, pitch: 0.055, fov: 33.5 },
  tall: { eye: [13_500, 5000, 47_000], yaw: 0.2, pitch: -0.2, fov: 53 },
};
/** The hour the picture is composed for: the town's lights are on, and the lamps carry the room. The day holds at it while the menu shows. */
export const MENU_HOUR = 20.9;
/** The moment of the wind and the traffic (s) the picture starts at: the clouds are clear of the PC. */
export const MENU_AIR = 155;

/** The desk of the full tower (layout y down). */
const DESK_FULL = 6860;
/** A smaller case has a higher desk. The eye follows it this far: all the way, and the lantern beside the menu would leave the picture. */
const FOLLOW = 0.5;
/** How far ahead the shot's target lies: inside the room, or the world would hold it back and move the eye. */
const AHEAD = 30_000;

/** The menu's view on a window of this shape, in a room with its desk at `deskY`. */
export function menuShot(aspect: number, deskY: number): OrbitView {
  const { eye, yaw, pitch, fov } = SHOTS[aspect > 1 ? 'wide' : 'tall'],
    [x, y, z] = eye,
    c = Math.cos(pitch);
  return {
    x: x - AHEAD * Math.sin(yaw) * c,
    y: y + (DESK_FULL - deskY) * FOLLOW - AHEAD * Math.sin(pitch),
    z: z - AHEAD * Math.cos(yaw) * c,
    yaw,
    pitch,
    fov,
    height: 2 * AHEAD * Math.tan((fov * Math.PI) / 360),
  };
}
