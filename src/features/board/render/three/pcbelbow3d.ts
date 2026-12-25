// The buses between two parts of a small board that talk but do not face each other (`partsCopper`'s `links`, pcbroute3d.ts): out of one side of the first, once round a corner, into the
// near side of the second, the lines nested. Pure geometry: whether a way is free is the router's to say.
import type { RectLike } from '@/core/render/three/geometry';

export type Pt = readonly [number, number];

/** The pitch of a bus, and how far under its part a run starts (units, 23 a mm). */
export const PITCH = 8.5,
  UNDER = 10;
/** The lines of a linked bus, the cut of its corner, and the margin at a side's ends. */
const LINKED = 8,
  CUT = 14,
  END = 14,
  SPAN = (LINKED - 1) * PITCH;

/** A rectangle with x and y changed over: a bus that runs down is one that runs across the turned board. */
export const turn = (r: RectLike): RectLike => ({ x: r.y, y: r.x, w: r.h, h: r.w });
export const turnPt = ([x, y]: Pt): Pt => [y, x];
const mirror = (r: RectLike): RectLike => ({ ...r, x: -r.x - r.w });

/** The sides a bus can leave the first part by, as a turned or mirrored sheet and the way back: south, east, west. */
const FRAMES: readonly { to: (r: RectLike) => RectLike; back: (p: Pt) => Pt }[] = [
  { to: (r) => r, back: (p) => p },
  { to: turn, back: turnPt },
  { to: (r) => turn(mirror(r)), back: ([x, y]) => [-y, x] },
];

/** The lines that leave `a` by its south side (`at` 0 to 1 along it) and turn once into the near side of `b`. None when `b` is not to that side, or a side is too short. */
function elbow(a: RectLike, b: RectLike, at: number): Pt[][] {
  const south = a.y + a.h,
    east = b.x > a.x + a.w,
    beside = east || b.x + b.w < a.x,
    from = a.x + END + at * (a.w - 2 * END - SPAN),
    into = b.y + (b.h - SPAN) / 2;
  if (!beside || Math.min(a.w, b.h) < SPAN + 2 * END || into < south + CUT + 8) {
    return [];
  }
  const way = east ? 1 : -1,
    end = east ? b.x + UNDER : b.x + b.w - UNDER;
  return Array.from({ length: LINKED }, (_, k): Pt[] => {
    const x = from + k * PITCH,
      y = into + (east ? LINKED - 1 - k : k) * PITCH;
    return [
      [x, south - UNDER],
      [x, y - CUT],
      [x + way * CUT, y],
      [end, y],
    ];
  });
}

/** Every way a bus can go from `a` round one corner to `b`, the best first. */
export const elbows = (a: RectLike, b: RectLike): Pt[][][] =>
  FRAMES.flatMap(({ to, back }) =>
    [1, 0.5, 0].map((at) => elbow(to(a), to(b), at).map((pts) => pts.map((p) => back(p)))),
  ).filter((lines) => lines.length > 0);
