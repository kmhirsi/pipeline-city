// The keys' one picture sheet, as a map: where each kind's sticker, the digits, the prints and the materials' grains sit on it (`sheet.ts` paints them).
// One sheet lets the whole heap draw at once. Pure.
import { KIND_IDS } from './kinds';
import type { KindId } from './types';

/** The sheet's size in pixels. */
export const SHEET = { w: 2048, h: 1024 } as const;

/** A rectangle of the sheet, in pixels (y down). */
export interface Patch {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Which point of the sheet (uv) a point of a piece shows. */
export type Cell = (x: number, y: number) => [number, number];

/** A sticker as painted, and the air round each patch (the small copies of the sheet blur one patch into the next). */
export const STICKER_PX = { w: 440, h: 240 } as const;
const GAP = 8;

export const stickerPatch = (kind: KindId): Patch => {
  const i = KIND_IDS.indexOf(kind);
  return {
    x: GAP / 2 + (i % 4) * (STICKER_PX.w + GAP),
    y: GAP / 2 + Math.floor(i / 4) * (STICKER_PX.h + GAP),
    ...STICKER_PX,
  };
};

/** The keypad's caps, in the order of its keys: ten digits, the lock, the way in. */
export const CAPS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'lock', '0', 'enter'] as const;
export const capPatch = (i: number): Patch => ({ x: 1804 + (i % 3) * 80, y: 4 + Math.floor(i / 3) * 80, w: 72, h: 72 });
/** A digit of a job's number, as printed on a sticker. */
export const digitPatch = (d: number): Patch => ({
  x: 1804 + (d % 5) * 48,
  y: 332 + Math.floor(d / 5) * 64,
  w: 40,
  h: 56,
});

export const PATCHES = {
  seal: { x: 1804, y: 468, w: 112, h: 112 },
  maker: { x: 1804, y: 596, w: 236, h: 64 },
  oval: { x: 1924, y: 468, w: 112, h: 112 },
  wood: { x: 4, y: 756, w: 1020, h: 260 },
  brushed: { x: 1036, y: 756, w: 500, h: 260 },
  worn: { x: 1548, y: 756, w: 440, h: 260 },
  white: { x: 2004, y: 980, w: 36, h: 36 },
} as const satisfies Record<string, Patch>;

const hold = (v: number): number => Math.min(1, Math.max(0, v));
/** A patch laid over a stretch of a key: `x0`..`x1` along it, `y0`..`y1` across it. */
export function cellOf(p: Patch, at: { x0: number; x1: number; y0: number; y1: number }): Cell {
  return (x, y) => [
    (p.x + hold((x - at.x0) / (at.x1 - at.x0)) * p.w) / SHEET.w,
    1 - (p.y + (1 - hold((y - at.y0) / (at.y1 - at.y0))) * p.h) / SHEET.h,
  ];
}

/** The plain white spot of the sheet: what a piece without a picture shows. */
export const WHITE: readonly [number, number] = [
  (PATCHES.white.x + PATCHES.white.w / 2) / SHEET.w,
  1 - (PATCHES.white.y + PATCHES.white.h / 2) / SHEET.h,
];
/** The materials' grains, over a whole key: it reaches 870 back and 480 on, and a grain runs down its sides. */
const WHOLE = { x0: -880, x1: 490, y0: -340, y1: 340 };
export const GRAIN = {
  wood: cellOf(PATCHES.wood, WHOLE),
  brushed: cellOf(PATCHES.brushed, WHOLE),
  worn: cellOf(PATCHES.worn, WHOLE),
} as const;
