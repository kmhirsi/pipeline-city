// The network leads from the west riser to the backs of the patch panel's jacks (docs/render/rack.md "The gear"): a servers' row over the other along the side, a
// lane beside the other along the panel, and one lead after the other leaves the bundle in a curve to its jack. Pure, in mm, in the rack's frame.
import type { Corner } from './bends';
import { BACK, UP } from './lead';
import type * as leadTypes from './lead';
import { PITCH, rowZ } from './rearlanes';

/** Where the leads run along the back of the patch panel: the first row's height over its foot, the front lane behind the panel's face. */
export const LACING = { y: 20, z: -86 } as const;
/** The punch-down blocks' face. */
const PUNCH = { y: 20, z: -45.5 } as const;
/** Where the lane `a` goes to the front inside the west posts, across. */
export const sideX = (a: number): number => -208.6 - PITCH * a;
/** The height of the row `j` along the side, and the lane `a` along the panel's back. */
export const rowY = (foot: number, j: number): number => foot + LACING.y + PITCH * j;
export const laneZ = (rail: number, a: number): number => rail + LACING.z - PITCH * (2 - a);

/** The panel as its back's leads need it: its foot, and the face of the posts that it stands on. */
export interface PanelBack {
  foot: number;
  rail: number;
}
/** From the riser's row `j`, lane `a`, to the back of the panel's jack at `x`. */
export function alongPanel(
  { j, a, x, tone }: { j: number; a: number; x: number; tone: number },
  { foot, rail }: PanelBack,
): { way: Corner[]; plug: leadTypes.PlugAt } {
  const y = rowY(foot, j),
    z = laneZ(rail, a),
    at = [x, foot + PUNCH.y, rail + PUNCH.z] as const;
  return {
    way: [[sideX(a), y, rowZ(j)], [sideX(a), y, z], [x, y, z], [x, at[1], at[2] - 8], at],
    plug: { kind: 'none', tone, at, out: BACK, up: UP },
  };
}
