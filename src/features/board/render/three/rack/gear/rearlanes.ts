// The lanes of the leads behind a rack (docs/render/rack.md "The gear"): their radii, their colours, and where each one's column is at the west post. Pure, in mm.

/** The radius of a power lead (three wires of 0.5 mm² in 5.6 mm) and of a network lead (a slim patch lead of 4 mm): slim ones, as an arm that folds takes. */
export const POWER_R = 2.8,
  DATA_R = 2;
/** The pitch of the network leads in a bundle. */
export const PITCH = 4.5;
/** The colours: the plugs of the strips A and B, the cords, the servers' network leads, the management's, the house's. */
export const TONES = {
  a: 0x2f_63_c8,
  b: 0xc2_3a_3a,
  cord: 0x1d_1e_22,
  lan: 0x2f_63_c8,
  management: 0xd4_af_5f,
  house: 0x95_9a_a3,
} as const;

/** The west riser behind the post's flange: the first column's x and the first row's z (a server has a row, its three leads the columns). */
const RISER = { x: -222.6, z: -6.5 } as const;
export const rowZ = (j: number): number => RISER.z - PITCH * j;
export const columnX = (a: number): number => RISER.x - PITCH * a;
/** The columns that the half rack's power leads go down in, and how far behind the posts: the brackets of the arms end before it. */
export const COLUMN = { z: -16.6, down: [-208, -214.4, -238.4, -244.8] } as const;
