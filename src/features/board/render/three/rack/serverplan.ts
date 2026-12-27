// Where the parts inside a server stand (docs/render/rack.md "Inside a server"), in mm in the server's frame (`plan.ts`: x across from its middle, y up from its
// floor, z to its rear). One layout for both chassis: the deep one has more board behind the processors, for long cards. Pure: numbers only.
import { BAYS, BOARD, FANS, SUPPLY } from './plan';
import type * as planTypes from './plan';

/** The board's top over the server's floor: on its standoffs. */
export const BOARD_TOP = 8;
/** The two processors' middles across the board and from its rear edge; a heatsink: across, along the air, its top over the board. */
export const CPUS = [76, 229] as const,
  SINK = { w: 78, d: 104, y: 150, h: 64 } as const;
/** The processor on its socket: the package's width and depth, its lid's top over the board (a heatsink's foot stands there), the socket's body. */
export const PACKAGE = { w: 58, d: 72, top: 7.8 } as const,
  SOCKET = { w: 72, d: 92 } as const;
/** The memory slots off their processor's middle, west to east. */
const BESIDE = [-57, -46, 46, 57] as const;
export const DIMMS: readonly number[] = CPUS.flatMap((c) => BESIDE.map((o) => c + o));

/** How much board there is behind the short server's (the riser for long cards stands on it). */
export const behind = ({ d }: Pick<planTypes.Chassis, 'd'>): number => d - 400;
/** A place on the board, from its west edge, as the x of the server's frame. */
export const boardX = (x: number): number => BOARD.x + x;

/** The middle of each fan across the server; a fan module along the air, its middle's height. */
export const FAN_X: readonly number[] = Array.from({ length: FANS.n }, (_, k) => (k - (FANS.n - 1) / 2) * FANS.pitch);
export const MODULE = { d: 38, y: FANS.size / 2 + 3 } as const;
/** The middle of each drive bay across the server, west to east. */
export const BAY_X: readonly number[] = BAYS.x.flatMap((x) =>
  Array.from({ length: BAYS.n }, (_, k) => x + (k + 0.5) * BAYS.pitch),
);
/** The west side of a supply, its front end and the board it plugs in, in a server `d` deep. */
export const supplyFront = (d: number): number => -d + SUPPLY.d;

/**
 * A slot of the riser: `x`: the riser board's face it stands on, `dir`: the way its card lies from there (-1 west, 1 east), `y`: its line's height. The card's
 * bracket is in the rear wall.
 */
export interface RiserSlot {
  x: number;
  dir: -1 | 1;
  y: number;
}
/** The slots in each chassis. In the short one a single card lies over the memory between the processors: no longer than a network card. */
export const riserSlots = ({ d }: Pick<planTypes.Chassis, 'd'>): readonly RiserSlot[] =>
  d < 500
    ? [{ x: -21, dir: -1, y: 61 }]
    : [
        { x: 8, dir: -1, y: 34 },
        { x: 8, dir: -1, y: 64 },
        { x: 10, dir: 1, y: 49 },
      ];
/** The longest card a slot takes, from its bracket (mm): to the air guide's rear in the short server. */
export const cardRoom = ({ d }: Pick<planTypes.Chassis, 'd'>): number => (d < 500 ? 150 : 292);

type Ends = readonly [number, number];
/** Where the rear wall is vented, as x and y: over the jacks, and between the cards and the supplies. */
export const ventsOf = (d: number): readonly (readonly [Ends, Ends])[] => {
  const overJacks = [
      [-208, d < 500 ? -142 : -118],
      [46, 80],
    ] as const,
    low = [
      [14, 128],
      [8, 30],
    ] as const,
    high = [
      [14, 128],
      [68, 82],
    ] as const,
    whole = [
      [-14, 128],
      [10, 80],
    ] as const;
  return d < 500 ? [overJacks, whole] : [overJacks, low, high];
};
