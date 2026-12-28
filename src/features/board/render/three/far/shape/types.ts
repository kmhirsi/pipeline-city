// What the far PC's shape is worked out from and what comes back (docs/render/farpc.md). No three here: a worker runs it (`farjob.worker.ts`).

/** The six ways a face can look, in this order: +x, -x, +y, -y, +z, -z. */
export type Way = 0 | 1 | 2 | 3 | 4 | 5;

/** The lamp of the lights that go with the fans (`LAMP` in `read.ts`). */
export const FAN_LAMP = 4;

/** One mesh (or one material's run of it) of the machine, and each place it stands at. */
export interface ShapePart {
  /** Its corners in its own space, and its triangles (none: three corners each). */
  pos: Float32Array;
  index: Uint32Array | null;
  /** The run of corners it draws (`index`'s, or `pos`'s). */
  start: number;
  count: number;
  /** The matrices to the machine's space, 16 numbers each: one, or one a copy. */
  at: Float32Array;
  /** Both its sides show. */
  both: boolean;
  /** Its light has a state of its own (`LAMP`). */
  lamp: number;
  /** It gives light. */
  lit: boolean;
  /** It gives light by a picture of its own (a row of small lamps). */
  dots: boolean;
  /** The rotor it turns with (an index of `ShapeJob.rotors`), or -1. */
  rotor: number;
}

/** A rotor: the point it turns about and the way of its axle (`Way`). */
export interface ShapeRotor {
  mid: [number, number, number];
  way: Way;
}

export interface ShapeJob {
  parts: ShapePart[];
  rotors: ShapeRotor[];
  /** The case: its least and its greatest corner. */
  lo: [number, number, number];
  hi: [number, number, number];
  /** The most triangles of the body, and the atlas's side (texels). */
  tris: number;
  atlas: number;
}

/** The triangles of one part (at one of its places) that a chart's picture is taken of: a run of `ShapeOut.picks`. */
export interface Shot {
  part: number;
  copy: number;
  start: number;
  count: number;
}

/** One flat piece of the body and its rectangle of the atlas. The picture is taken along `way`, of what lies between `near` and `far` on that axis. */
export interface Chart {
  way: Way;
  /** The rectangle in the atlas (texels). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** What the rectangle shows, on the way's two side axes (`sides`). */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  near: number;
  far: number;
  shots: Shot[];
}

/** How a corner takes its picture: a body with no hole, one with the picture's holes, one colour for all of it with its own round normals, a stack of fins (no hole, and the dark between the fins), or one of fins thinner than a texel, which the shader draws (`Comb`). */
export const LOOK = { whole: 0, cut: 1, swatch: 2, fins: 3, comb: 4 } as const;
export type Look = (typeof LOOK)[keyof typeof LOOK];

/** The fins of a run of corners: where the first starts on their thin axis, their pitch, the share of it that a fin takes, and how deep the gaps are (pitches). */
export interface Comb {
  first: number;
  count: number;
  fins: [number, number, number, number];
}

export interface ShapeOut {
  pos: Float32Array;
  /** The atlas's place of each corner (0 to 1). */
  uv: Float32Array;
  /** The normal of each corner (-127 to 127). */
  normal: Int8Array;
  /** Of each corner: its way, its lamp, its look (`LOOK`), and its rotor plus one. */
  kind: Uint8Array;
  index: Uint32Array;
  combs: Comb[];
  charts: Chart[];
  /** Corners of the parts (as `index` counts them), by run (`Shot`). */
  picks: Uint32Array;
  /** Texels of the atlas a unit, on a face toward the player. */
  scale: number;
  /** For the log and the tests: how many bodies were read and kept, and the time it took (ms). */
  stats: { read: number; kept: number; boxes: number; fine: number; ms: number };
}

/** The axis of a way, and which end of it it looks to. */
const AXES = [0, 0, 1, 1, 2, 2] as const;
export const axisOf = (way: Way): 0 | 1 | 2 => AXES[way];
export const signOf = (way: Way): 1 | -1 => ((way & 1) === 0 ? 1 : -1);
/** All ways. */
export const WAYS = [0, 1, 2, 3, 4, 5] as const;
/** The way along an axis (0 to 2), to its low end or to its high one. */
export const wayAt = (axis: number, low: boolean): Way => WAYS[2 * axis + (low ? 1 : 0)] ?? 0;
/** The two axes across a way, right then up as a camera that looks at the face has them. */
export function sides(way: Way): [number, number] {
  const a = axisOf(way),
    p = (a + 1) % 3,
    q = (a + 2) % 3;
  return signOf(way) > 0 ? [p, q] : [q, p];
}

/** Is a piece of this look one colour, with normals of its own? */
export const isPlain = (look: Look): boolean => look === LOOK.swatch || look === LOOK.comb;

/** An entry of a list of numbers that is known to be there. */
export const at = (list: ArrayLike<number>, i: number): number => list[i] ?? 0;
