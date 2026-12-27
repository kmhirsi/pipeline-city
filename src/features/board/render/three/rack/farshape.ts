// A part's shape from afar (docs/render/rack.md, "From afar"): its bodies one by one, the small ones gone and the fine ones (a plate full of holes, a rounded
// block, a screw) as plain boxes. It goes on the geometry as its lower level (`userData.low`, `lowOf`), which the rack's stand-ins draw (`partlod.ts`).
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { lowOf } from '@/core/render/three/merge';
import { isMesh } from '@/core/render/three/nodes';
import { must } from '@/core/render/must';

/** A body whose largest side is under this (square units: 10 mm², a few pixels at most) is not seen from where the stand-ins draw. */
const SPECK = 5300;
/** A body of more triangles than this draws as a box when it fills one: a plain box has 12. */
const FINE = 12;
/** It fills a box when it is a sheet (its least side under `THIN` of its next), or its faces have at least `FULL` of the box's. */
const THIN = 0.2,
  FULL = 0.55;
/** A fine body under this size (corner to corner: 52 mm) is a box whatever its shape: a port or a fan of the server's rear is a few dozen pixels at most from there. */
const TINY = 1200;

/** One body of a geometry: its first corners, three a triangle, and its box. */
interface Body {
  tris: number[];
  box: Box3;
  area: number;
}

const a = new Vector3(),
  b = new Vector3(),
  c = new Vector3();

/** The corner that stands for each: corners in one place are one, and so are all of a triangle. */
function joined(pos: threeTypes.BufferAttribute | threeTypes.InterleavedBufferAttribute): (i: number) => number {
  const up = new Int32Array(pos.count).map((_, i) => i),
    at = new Map<string, number>();
  const root = (i: number): number => {
    let r = i;
    while (up[r] !== r) {
      up[r] = up[up[r] ?? r] ?? r;
      r = up[r] ?? r;
    }
    return r;
  };
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 4)},${Math.round(pos.getY(i) * 4)},${Math.round(pos.getZ(i) * 4)}`,
      same = at.get(key);
    if (same === undefined) {
      at.set(key, i);
    } else {
      up[root(i)] = root(same);
    }
    if (i % 3 > 0) {
      up[root(i)] = root(i - (i % 3));
    }
  }
  return root;
}

/** The bodies of an unindexed geometry. */
function bodiesOf(g: threeTypes.BufferGeometry): Body[] {
  const pos = g.getAttribute('position'),
    root = joined(pos),
    all = new Map<number, Body>();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const r = root(i),
      body = all.get(r) ?? { tris: [], box: new Box3(), area: 0 };
    all.set(r, body);
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    body.tris.push(i);
    body.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    body.area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return [...all.values()];
}

/** Does a box stand for this body? */
function boxy({ box, area, tris }: Body): boolean {
  const size = box.getSize(new Vector3()),
    [least = 0, next = 0] = size.toArray().toSorted((p, q) => p - q),
    faces = 2 * (size.x * size.y + size.y * size.z + size.z * size.x);
  return tris.length > FINE && (size.length() < TINY || least < THIN * next || area > FULL * faces);
}

/** The corners of a box's 12 triangles: for each face its way out, and its four corners by the box's ends (0 the least, 1 the greatest). */
const FACES = [0, 1, 2].flatMap((axis) =>
  [0, 1].map((end) => {
    const u = (axis + 1) % 3,
      v = (axis + 2) % 3,
      ring = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([p = 0, q = 0]) => {
        const at = [0, 0, 0];
        at[axis] = end;
        at[u] = p;
        at[v] = q;
        return at;
      }),
      way = [0, 0, 0];
    way[axis] = end * 2 - 1;
    return { way, corners: (end > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => ring[k] ?? [0, 0, 0]) };
  }),
);

/** The attributes of the new geometry, filled as the bodies are read. */
type Out = Map<string, { size: number; data: number[] }>;

/** The body as a box: its places and its faces' ways, all else as its first corner has it. */
function boxed({ box, tris }: Body, g: threeTypes.BufferGeometry, out: Out): void {
  const ends = [box.min.toArray(), box.max.toArray()],
    from = tris[0] ?? 0;
  // (a corner's value of an attribute's component `k`)
  const at = (name: string, [k, way, corner]: readonly [number, number[], number[]]): number => {
    if (name === 'position') {
      return ends[corner[k] ?? 0]?.[k] ?? 0;
    }
    return name === 'normal' ? (way[k] ?? 0) : g.getAttribute(name).getComponent(from, k);
  };
  for (const [name, { size, data }] of out) {
    for (const { way, corners } of FACES) {
      for (const corner of corners) {
        data.push(...Array.from({ length: size }, (_, k) => at(name, [k, way, corner])));
      }
    }
  }
}

/** The body as it is. */
function kept({ tris }: Body, g: threeTypes.BufferGeometry, out: Out): void {
  for (const first of tris) {
    for (let i = first; i < first + 3; i++) {
      for (const [name, { size, data }] of out) {
        const old = g.getAttribute(name);
        for (let k = 0; k < size; k++) {
          data.push(old.getComponent(i, k));
        }
      }
    }
  }
}

/** Is the body too small to see? (Its two greater sides make its largest face.) */
function isSpeck({ box }: Body): boolean {
  const [, wide = 0, long = 0] = box
    .getSize(new Vector3())
    .toArray()
    .toSorted((p, q) => p - q);
  return wide * long < SPECK;
}

/** Is the box `inner` in the box `outer`, and smaller? */
const within = (inner: Box3, outer: Box3): boolean => outer.containsBox(inner) && !inner.containsBox(outer);

/** One flat triangle from end to end of the whole shape: it draws nothing, and the shape keeps its bounds (`lowOf` asks for them) whatever is gone from it. */
function hem(g: threeTypes.BufferGeometry, from: number, out: Out): void {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox ?? new Box3();
  for (const [name, { size, data }] of out) {
    for (const end of [min, max, max]) {
      data.push(
        ...(name === 'position'
          ? end.toArray()
          : Array.from({ length: size }, (_, k) => g.getAttribute(name).getComponent(from, k))),
      );
    }
  }
}

/** The geometry from afar, or null: it would save little. */
function farShape(full: threeTypes.BufferGeometry): threeTypes.BufferGeometry | null {
  const g = full.index ? full.toNonIndexed() : full,
    out: Out = new Map(Object.entries(g.attributes).map(([name, x]) => [name, { size: x.itemSize, data: [] }]));
  const bodies = bodiesOf(g),
    boxes = bodies.filter((o) => boxy(o)),
    // (what lies in a body that draws as a box is not seen)
    seen = bodies.filter((o) => !isSpeck(o) && !boxes.some((x) => x !== o && within(o.box, x.box)));
  hem(g, bodies[0]?.tris[0] ?? 0, out);
  for (const body of seen) {
    if (boxy(body)) {
      boxed(body, g, out);
    } else {
      kept(body, g, out);
    }
  }
  const count = must(out.get('position'), 'places').data.length / 3;
  if (count === 0 || count > 0.8 * g.getAttribute('position').count) {
    return null;
  }
  const low = new BufferGeometry();
  for (const [name, x] of out) {
    low.setAttribute(name, new BufferAttribute(new Float32Array(x.data), x.size));
  }
  return low;
}

/** The shapes made, by what tells a geometry from another: two servers of one kind are alike, and the reading takes a while. */
const made = new Map<string, threeTypes.BufferGeometry | null>();

function shapeOnce(g: threeTypes.BufferGeometry): threeTypes.BufferGeometry | null {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox ?? new Box3(),
    ends = [...min.toArray(), ...max.toArray()].map((v) => Math.round(v)).join(','),
    key = `${Object.keys(g.attributes).join(',')}|${g.index?.count ?? 0}|${g.getAttribute('position').count}|${ends}`;
  const known = made.get(key);
  if (known !== undefined) {
    return known;
  }
  const low = farShape(g);
  made.set(key, low);
  return low;
}

const corners = (g: threeTypes.BufferGeometry): number => g.index?.count ?? g.getAttribute('position').count;

/** Puts its shape from afar on each solid mesh under `root`; a picture's face keeps its own. */
export function setFar(root: threeTypes.Object3D): void {
  root.traverse((o) => {
    if (
      !isMesh(o) ||
      Array.isArray(o.material) ||
      o.material.transparent ||
      ('map' in o.material && o.material.map !== null)
    ) {
      return;
    }
    const low = shapeOnce(o.geometry);
    // (a part of the PC can have a plainer one already)
    if (low && corners(low) < corners(lowOf(o.geometry) ?? o.geometry)) {
      o.geometry.userData['low'] = low;
    }
  });
}
