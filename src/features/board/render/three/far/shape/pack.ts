// The rectangles of the pieces in the atlas (docs/render/farpc.md "The picture"): pieces that lie near over each other share one.
import { UNDER } from './charts';
import type * as chartTypes from './charts';
import { at, isPlain, LOOK, signOf } from './types';
import type * as types from './types';

type Piece = chartTypes.Piece;

/** A picture is taken from this far over its face. */
const OVER = 110;
/** How fine the picture is on each way against the way to the player (+z): the back and the underside are seldom seen. */
const SHARP = [0.75, 0.75, 0.8, 0.45, 1, 0.4];
/** The gap round each rectangle, its least side, and a swatch's side (texels). */
const GAP = 3,
  SMALL = 2,
  SWATCH = 4;
/** The gap more round a light: in the coarse levels of the atlas it would shine into what is next to it. */
const CLEAR = 8;
/** Pieces of one way that lie this near over each other, one within the other's outline, share a picture. */
const SAME = 130,
  OUT = 60;

/** Pieces with one picture: its ends are theirs together. */
export interface Group extends Pick<Piece, 'way' | 'look' | 'rotor' | 'u' | 'v' | 'z'> {
  pieces: Piece[];
  /** Where its first piece lies: the others are near that. */
  base: number;
  /** Its ends along the way: a much deeper one would put what is far under a plate in the holes of the plate. */
  first: [number, number];
}

const top = (p: Pick<Piece, 'way' | 'z'>): number => (signOf(p.way) > 0 ? p.z[1] : -p.z[0]);
const depth = ([lo, hi]: [number, number]): number => hi - lo;
const holds = (g: [number, number], p: [number, number]): boolean => p[0] > g[0] - OUT && p[1] < g[1] + OUT;
const grown = (g: [number, number], p: [number, number]): [number, number] => [
  Math.min(g[0], p[0]),
  Math.max(g[1], p[1]),
];

/** The pieces by the picture they share. */
export function groupsOf(pieces: readonly Piece[]): Group[] {
  const out: Group[] = [],
    size = (p: Piece): number => (p.u[1] - p.u[0]) * (p.v[1] - p.v[0]);
  for (const p of pieces.toSorted((a, b) => size(b) - size(a))) {
    const alone = isPlain(p.look) || p.look === LOOK.fins || p.rotor > 0 || p.alone === true,
      g = alone
        ? undefined
        : out.find(
            (x) =>
              x.way === p.way &&
              !isPlain(x.look) &&
              x.look !== LOOK.fins &&
              x.rotor === 0 &&
              x.pieces[0]?.alone !== true &&
              Math.abs(x.base - top(p)) < SAME &&
              depth(grown(x.z, p.z)) < depth(x.first) + SAME &&
              holds(x.u, p.u) &&
              holds(x.v, p.v),
          );
    if (g) {
      g.pieces.push(p);
      g.u = grown(g.u, p.u);
      g.v = grown(g.v, p.v);
      g.z = grown(g.z, p.z);
    } else {
      out.push({
        way: p.way,
        look: p.look,
        rotor: p.rotor,
        u: p.u,
        v: p.v,
        z: p.z,
        pieces: [p],
        base: top(p),
        first: p.z,
      });
    }
  }
  return out;
}

/** The size of a piece's rectangle at `scale` texels a unit (`gap` left out). */
function sizeAt(p: Group, scale: number, atlas: number): { w: number; h: number } {
  if (isPlain(p.look)) {
    return { w: SWATCH, h: SWATCH };
  }
  const k = scale * at(SHARP, p.way),
    side = (d: number): number => Math.min(atlas - 2 * GAP, Math.max(SMALL, Math.ceil(d * k)));
  return { w: side(p.u[1] - p.u[0]), h: side(p.v[1] - p.v[0]) };
}

/** The gap more round a piece's rectangle. */
const roomOf = (g: Group): number => (g.pieces[0]?.alone === true ? CLEAR : 0);

/** Its rectangle with that gap. */
function placeAt(p: Group, scale: number, atlas: number): { w: number; h: number } {
  const { w, h } = sizeAt(p, scale, atlas),
    more = 2 * roomOf(p);
  return { w: Math.min(atlas - 2 * GAP, w + more), h: Math.min(atlas - 2 * GAP, h + more) };
}

/** Places the rectangles in rows, the tallest first. Null: they do not fit. */
function rows(sizes: readonly { w: number; h: number }[], atlas: number): { x: number; y: number }[] | null {
  const out = sizes.map(() => ({ x: 0, y: 0 })),
    order = sizes.map((_, i) => i).toSorted((a, b) => (sizes[b]?.h ?? 0) - (sizes[a]?.h ?? 0));
  let x = GAP,
    y = GAP,
    row = 0;
  for (const i of order) {
    const { w, h } = sizes[i] ?? { w: 0, h: 0 };
    if (x + w + GAP > atlas) {
      x = GAP;
      y += row + 2 * GAP;
      row = 0;
    }
    if (y + h + GAP > atlas) {
      return null;
    }
    out[i] = { x, y };
    x += w + 2 * GAP;
    row = Math.max(row, h);
  }
  return out;
}

/** The finest picture that the atlas has room for: the rectangle of each piece, and the texels a unit. */
export function pack(pieces: readonly Group[], atlas: number): { rects: types.Chart[]; scale: number } {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2,
      fits = rows(
        pieces.map((p) => placeAt(p, mid, atlas)),
        atlas,
      );
    if (fits) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const sizes = pieces.map((p) => sizeAt(p, lo, atlas)),
    spots =
      rows(
        pieces.map((p) => placeAt(p, lo, atlas)),
        atlas,
      ) ?? [];
  const rects = pieces.map((p, i) => {
    const up = signOf(p.way) > 0,
      { x, y } = spots[i] ?? { x: 0, y: 0 },
      room = roomOf(p);
    return {
      way: p.way,
      x: x + room,
      y: y + room,
      ...(sizes[i] ?? { w: 0, h: 0 }),
      u0: p.u[0],
      v0: p.v[0],
      u1: p.u[1],
      v1: p.v[1],
      near: up ? p.z[1] + OVER : p.z[0] - OVER,
      far: up ? Math.min(p.z[0], p.first[0] - UNDER) : Math.max(p.z[1], p.first[1] + UNDER),
      shots: [],
    } satisfies types.Chart;
  });
  return { rects, scale: lo };
}
