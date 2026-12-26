// What of the streets no eye in the room can ever see (`seen.ts` has the idea, and says how to make the answer again): the ground near the
// window in cells, each with the height under which nothing on it is seen, and each block's pavement, seen or not. What stands in the streets
// (the paint, the pits, the lamps, the parked cars) is hidden when all the cells under it are.
import { CURB, GRID, blockRect, inCity } from './plan';
import type * as planTypes from './plan';
import data from './seen.data.json';

/** The ground in cells (m): all the paint, the lamps and the parked cars that hide anywhere stand on it. */
const CELL = 8,
  AREA = { x0: -640, x1: 576, z0: -704, z1: 8 } as const,
  WIDE = (AREA.x1 - AREA.x0) / CELL,
  DEEP = (AREA.z1 - AREA.z0) / CELL;
/** The highest height kept for a cell (m): four bits a cell. */
const MOST = 15;

/** The cell that holds place `v`, counted from the side `from`. */
const cell = (v: number, from: number): number => Math.floor((v - from) / CELL);

/** The cells' rects, row by row. */
export const groundCells = (): planTypes.Rect[] =>
  Array.from({ length: WIDE * DEEP }, (_, k) => {
    const x0 = AREA.x0 + (k % WIDE) * CELL,
      z0 = AREA.z0 + Math.floor(k / WIDE) * CELL;
    return { x0, x1: x0 + CELL, z0, z1: z0 + CELL };
  });

/** The blocks that have a pavement round them (our own too), in the order the streets lay them. */
export function pavements(): [i: number, j: number][] {
  const out: [number, number][] = [];
  for (let j = GRID.row0; j < GRID.rows; j++) {
    for (let i = GRID.col0; i < GRID.col1; i++) {
      if (inCity(i, j) || (i === 0 && j === -1)) {
        out.push([i, j]);
      }
    }
  }
  return out;
}

/** A block's pavement, out to the kerbs. */
export function pavementRect([i, j]: readonly [number, number]): planTypes.Rect {
  const w = GRID.walk,
    b = blockRect(i, j);
  return { x0: b.x0 - w, x1: b.x1 + w, z0: b.z0 - w, z1: b.z1 + w };
}

/** The height hidden for sure, from `hiddenUnder`'s: a little low, so a place between two of the points looked from is safe. */
const sure = (under: number, { x0, z0 }: planTypes.Rect): number => under - 1 - Math.hypot(x0, z0) / 1000;

const packed = (bytes: readonly number[]): string => btoa(bytes.map((b) => String.fromCodePoint(b)).join(''));
const bytesOf = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.codePointAt(0) ?? 0);

/** The kept answer for the cells, two a byte. */
export function keptGround(under: ArrayLike<number>): string {
  const levels = groundCells().map((r, k) => {
      const m = Math.floor(sure(under[k] ?? 0, r));
      return Math.max(0, Math.min(MOST, m));
    }),
    out: number[] = [];
  for (let k = 0; k < levels.length; k += 2) {
    out.push((levels[k] ?? 0) * 16 + (levels[k + 1] ?? 0));
  }
  return packed(out);
}

/** The kept answer for the pavements, a byte each: 1 when hidden (a park's lawn and paths lie a little over the kerb). */
export const keptPavements = (under: ArrayLike<number>): string =>
  packed(pavements().map((p, k) => (sure(under[k] ?? 0, pavementRect(p)) > CURB + 0.2 ? 1 : 0)));

/** What the glass sees of the streets. */
export interface GroundSeen {
  /** Whether no eye sees anything on `r` from the ground to `top` (m). */
  hides: (r: planTypes.Rect, top: number) => boolean;
  /** Whether no eye sees the `k`th of `pavements`. */
  hidesPavement: (k: number) => boolean;
}

/** The kept answer, read. */
export function groundSeen(): GroundSeen {
  const cells = bytesOf(data.ground),
    walks = bytesOf(data.pavements);
  const level = (k: number): number => {
    const b = cells[Math.floor(k / 2)] ?? 0;
    return k % 2 === 0 ? Math.floor(b / 16) : b % 16;
  };
  return {
    hidesPavement: (k) => walks[k] === 1,
    hides: (r, top) => {
      if (r.x0 < AREA.x0 || r.x1 >= AREA.x1 || r.z0 < AREA.z0 || r.z1 >= AREA.z1) {
        return false;
      }
      for (let z = cell(r.z0, AREA.z0); z <= cell(r.z1, AREA.z0); z++) {
        for (let x = cell(r.x0, AREA.x0); x <= cell(r.x1, AREA.x0); x++) {
          if (level(z * WIDE + x) < Math.max(1, top)) {
            return false;
          }
        }
      }
      return true;
    },
  };
}
