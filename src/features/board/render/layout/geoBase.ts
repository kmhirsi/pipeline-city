// The measures the board geometry's parts share (`boardlayout.ts`).

import type { Rect } from './base';
import { IO_X } from './ioPorts';

/** A rect from its position and size. */
// oxlint-disable-next-line eslint/max-params -- x, y, w, h is a rect's own order, written at every placement
export const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

/** The value, which the geometry relies on being there. */
export function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`board geometry: no ${what}`);
  }
  return value;
}

/** A heatsink fan's side: a 40 mm fan (`fanLen(40)`). */
export const SINK_FAN = 920;
/** The rim of a fan sink's housing round the fan's square (sink3d.ts, sinkArt.ts), and how far a fan's square keeps from its neighbours: the rim and 30 more. */
export const SINK_FAN_RIM = 30;
/** The width of a one-column pin header. */
export const HDR1 = 52 + 24;
/** A memory socket: the stick's width as the 2D lays it flat, and its length (a real DIMM's 133 mm at the board's scale). */
export const DIMM_W0 = 170,
  DIMM_H0 = 2400;

/** The board's west edge (every tier's): the rear I/O plate overhangs it into the case's rear wall. */
export const BD_X = IO_X + 210;
/** The USB hub controller between the rear I/O and the CPU, level with the CPU's centre (west of the regulators' controllers and their fan header). */
export const HUB: Rect = R(IO_X + 960, -130, 260, 260);
/** The rear I/O's shield plate (the connectors sit on it with their mouths facing west; the traces arrive at its east edge). */
export const IO_PLATE: Rect = R(IO_X, -2068, 400, 2783);
