// The buildings' rings as plain arrays (`rings.ts`), so a worker can build them (`massjob.worker.ts`) and the page takes them with no copy.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type * as castersTypes from '../casters';
import type { MassRing } from './rings';
import type { SignWash } from './types';

/** A ball: its middle and its radius. */
type Ball = readonly [x: number, y: number, z: number, r: number];

/** A geometry with no index: each attribute's values, how many a vertex has, and the ball round it. */
interface Shape {
  parts: { name: string; values: Float32Array<ArrayBuffer>; size: number }[];
  ball: Ball | null;
}

/** What a sweep cuts (`../sweep.ts`): a shape, its pieces' balls and where each piece starts in it. */
interface Pieces {
  shape: Shape;
  balls: Ball[];
  at: number[];
}

interface PackedRing extends Pieces {
  from: number;
  cast: Pieces | null;
}

/** All that the worker built: the rings, and the signs that light a wall. */
export interface PackedMass {
  rings: PackedRing[];
  washes: SignWash[];
}

const ballFrom = ({ center: { x, y, z }, radius }: Sphere): Ball => [x, y, z, radius];
const sphereOf = ([x, y, z, r]: Ball): Sphere => new Sphere(new Vector3(x, y, z), r);

function shapeFrom(g: BufferGeometry): Shape {
  const parts = Object.entries(g.attributes).map(([name, { array, itemSize }]) => ({
    name,
    values: new Float32Array(array),
    size: itemSize,
  }));
  return { parts, ball: g.boundingSphere && ballFrom(g.boundingSphere) };
}

function geometryOf({ parts, ball }: Shape): BufferGeometry {
  const g = new BufferGeometry();
  for (const { name, values, size } of parts) {
    g.setAttribute(name, new BufferAttribute(values, size));
  }
  g.boundingSphere = ball && sphereOf(ball);
  return g;
}

const piecesFrom = ({ geometry, balls, at }: castersTypes.CastRing): Pieces => ({
  shape: shapeFrom(geometry),
  balls: balls.map((b) => ballFrom(b)),
  at,
});

const piecesOf = ({ shape, balls, at }: Pieces): castersTypes.CastRing => ({
  geometry: geometryOf(shape),
  balls: balls.map((b) => sphereOf(b)),
  at,
});

export const packRings = (rings: readonly MassRing[]): PackedRing[] =>
  rings.map((r) => ({ ...piecesFrom(r), from: r.from, cast: r.cast && piecesFrom(r.cast) }));

export const unpackRings = (rings: readonly PackedRing[]): MassRing[] =>
  rings.map((r) => ({ ...piecesOf(r), from: r.from, cast: r.cast && piecesOf(r.cast) }));

/** The arrays that go from the worker to the page by transfer. */
export const buffersOf = (rings: readonly PackedRing[]): ArrayBuffer[] =>
  rings.flatMap(({ shape, cast }) => [...shape.parts, ...(cast?.shape.parts ?? [])].map(({ values }) => values.buffer));
