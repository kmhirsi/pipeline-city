// A plug's real box (cablereach3d.ts): its length, width and thickness, read off its model, and how it keeps out of what it falls on. No plug has a
// size written down for its fall: a plug of another shape lies on its own faces.
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { isMesh } from '@/core/render/three/nodes';
import type * as ropeTypes from '@/core/render/three/rope';
import { T, V, middle } from './cablegeom3d';
import type * as cablegeom3dTypes from './cablegeom3d';

type V3 = ropeTypes.V3;

/** A plug's box as it stands in its socket: its middle off the seat, its half sizes, and the way each runs: along the cable, across it the wide way, and the thin way. */
export interface PlugBox {
  mid: V3;
  half: V3;
  axes: [V3, V3, V3];
}

/** What a rig says of its plug: the socket it is built in, and how far each strand leaves it straight. */
interface Socket {
  seat: cablegeom3dTypes.Seat;
  lead: number;
}

/** What a plug keeps out of, as a cable does. */
interface Bodies {
  planes: readonly ropeTypes.Plane[];
  solids: readonly ropeTypes.Solid[];
}

const known = new WeakMap<threeTypes.Object3D, PlugBox>();

/** The points of the model `root`, in the frame its socket is in (the parent's place left out). */
function pointsOf(root: threeTypes.Object3D): Vector3[] {
  const out: Vector3[] = [];
  const take = (m: threeTypes.Mesh, at: threeTypes.Matrix4): void => {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      out.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(at));
    }
  };
  const walk = (o: threeTypes.Object3D, to: threeTypes.Matrix4): void => {
    o.updateMatrix();
    const at = to.clone().multiply(o.matrix);
    if (o instanceof InstancedMesh) {
      const each = new Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, each);
        take(o, at.clone().multiply(each));
      }
    } else if (isMesh(o)) {
      take(o, at);
    }
    for (const c of o.children) {
      walk(c, at);
    }
  };
  walk(root, new Matrix4());
  return out;
}

/** The least and the most of the points along `u`. */
function span(pts: readonly Vector3[], u: Vector3): [number, number] {
  let lo = Infinity,
    hi = -Infinity;
  for (const p of pts) {
    const d = p.dot(u);
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  return [lo, hi];
}

/** The turns round the cable's axis that are tried for the flattest box (over a quarter turn: a box is the same a quarter on). */
const TURNS = 18;

function measure({ seat, lead }: Socket, root: threeTypes.Object3D, exits: readonly ropeTypes.RopeEnd[]): PlugBox {
  const along = V(middle(exits).dir),
    // (each strand leaves the plug straight: that much of the cable turns with it and lies as it does)
    leads = exits.map((e) => V(e.at).addScaledVector(V(e.dir), lead)),
    pts = [...pointsOf(root), ...leads],
    side = new Vector3(Math.abs(along.x) < 0.9 ? 1 : 0, Math.abs(along.x) < 0.9 ? 0 : 1, 0);
  side.addScaledVector(along, -side.dot(along)).normalize();
  let best = { thin: Infinity, u: side, v: side };
  for (let k = 0; k < TURNS; k++) {
    const u = side.clone().applyAxisAngle(along, (k * Math.PI) / 2 / TURNS),
      v = new Vector3().crossVectors(along, u),
      [a0, a1] = span(pts, u),
      [b0, b1] = span(pts, v),
      thin = Math.min(a1 - a0, b1 - b0);
    if (thin < best.thin - 1e-6) {
      best = a1 - a0 >= b1 - b0 ? { thin, u, v } : { thin, u: v, v: u };
    }
  }
  const axes = [along, best.u, best.v],
    mid = V(seat.at).negate(),
    half: number[] = [];
  for (const u of axes) {
    const [lo, hi] = pts.length > 0 ? span(pts, u) : [0, 0];
    mid.addScaledVector(u, (lo + hi) / 2);
    half.push((hi - lo) / 2);
  }
  const [a = 0, b = 0, c = 0] = half;
  return { mid: T(mid), half: [a, b, c], axes: [T(along), T(best.u), T(best.v)] };
}

/** The box of a rig's plug model `root` with the straight leads out of it (measured once a model). `strands`: where its cable leaves it. */
export function plugBox(
  rig: Socket,
  { root, strands }: { root: threeTypes.Object3D; strands: readonly ropeTypes.RopeEnd[] },
): PlugBox {
  const had = known.get(root),
    box = had ?? measure(rig, root, strands);
  known.set(root, box);
  return box;
}

/** The box at a pose: its middle, and its three half sizes as they lie. */
function standing(box: PlugBox, { at, q }: cablegeom3dTypes.Pose): { mid: Vector3; arms: Vector3[] } {
  const arms = box.axes.map((u, i) =>
    V(u)
      .multiplyScalar(box.half[i] ?? 0)
      .applyQuaternion(q),
  );
  return { mid: V(box.mid).applyQuaternion(q).add(V(at)), arms };
}

/** How far the box reaches from its middle along `n`. */
const reachOn = (arms: readonly Vector3[], n: Vector3): number => arms.reduce((s, a) => s + Math.abs(a.dot(n)), 0);

/** The eight corners of a plug's box at a pose. */
export function cornersOf(box: PlugBox, pose: cablegeom3dTypes.Pose): V3[] {
  const { mid, arms } = standing(box, pose);
  return Array.from({ length: 8 }, (_, k) => {
    const p = mid.clone();
    for (const [i, a] of arms.entries()) {
      p.addScaledVector(a, Math.floor(k / 2 ** i) % 2 === 0 ? -1 : 1);
    }
    return T(p);
  });
}

/** The least move that takes the span `lo..hi` clear of `a..b`, each way. */
const waysOut = (lo: number, hi: number, [a, b]: readonly [number, number]): [number, number] => [a - hi, b - lo];

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;

/** The span of the box about `mid` along each world axis. */
function spans(mid: Vector3, arms: readonly Vector3[]): [number, number][] {
  return AXES.map((u) => {
    const c = mid.dot(u),
      r = reachOn(arms, u);
    return [c - r, c + r];
  });
}

/** How deep the spans go into the solid: the least of the three (0: clear of it). */
function deepIn(at: readonly [number, number][], s: ropeTypes.Solid): number {
  const deep = at.map(([lo, hi], j) => Math.min(hi - (s.min[j] ?? 0), (s.max[j] ?? 0) - lo));
  return Math.max(0, Math.min(...deep));
}

/** How deep the box about `mid` stands in all that it keeps out of. */
function trouble(mid: Vector3, arms: readonly Vector3[], { planes, solids }: Bodies): number {
  const at = spans(mid, arms);
  let sum = 0;
  for (const { n, d } of planes) {
    sum += Math.max(0, d + reachOn(arms, V(n)) - mid.dot(V(n)));
  }
  for (const s of solids) {
    sum += deepIn(at, s);
  }
  return sum;
}

/** The rounds of pushes: a plug between two parts comes out of one, then of the other. */
const ROUNDS = 6;

/** What a unit left to go in the other bodies counts for against a unit of the way out of one: a plug goes a little round to come clear, never past a whole part. */
const LEFT = 3;

/** Push `mid` out of the solid the short way, and rather one that leaves it clear of the rest. */
function outOf(mid: Vector3, arms: readonly Vector3[], { s, all }: { s: ropeTypes.Solid; all: Bodies }): void {
  const at = spans(mid, arms);
  if (deepIn(at, s) <= 0) {
    return;
  }
  const ways = at
    .flatMap(([lo, hi], j) =>
      waysOut(lo, hi, [s.min[j] ?? 0, s.max[j] ?? 0]).map((by) =>
        mid.clone().addScaledVector(AXES[j] ?? AXES[0], by * (1 + 1e-9)),
      ),
    )
    .map((to) => ({ to, cost: to.distanceTo(mid) + LEFT * trouble(to, arms, all) }));
  const [way] = ways.toSorted((a, b) => a.cost - b.cost);
  if (way) {
    mid.copy(way.to);
  }
}

/** Where the plug at `pose` goes to stand clear of the planes and the solids with its whole box, moved the least and not turned. */
export function clearOf(box: PlugBox, pose: cablegeom3dTypes.Pose, all: Bodies): V3 {
  const { mid, arms } = standing(box, pose),
    was = mid.clone();
  for (let k = 0; k < ROUNDS; k++) {
    const from = mid.clone();
    for (const s of all.solids) {
      outOf(mid, arms, { s, all });
    }
    for (const { n, d } of all.planes) {
      const up = V(n),
        low = d + reachOn(arms, up) - mid.dot(up);
      mid.addScaledVector(up, Math.max(0, low));
    }
    if (mid.distanceToSquared(from) < 1e-6) {
      break;
    }
  }
  return T(mid.sub(was).add(V(pose.at)));
}

/** A deck this level (its normal's rise) is one to lie on. */
const LEVEL = 0.7;

/**
 * The turn of a plug that comes down on its `deck`: flat on its wide face, its cable along the deck. `toward`: which way the cable goes from it, for a
 * plug that hangs straight down. It turns over the last of the way, so a falling plug lies over with no jump. A plug in front of a deck that stands (the
 * board) keeps its turn.
 */
export function layFlat(
  box: PlugBox,
  pose: cablegeom3dTypes.Pose,
  { deck, toward }: { deck: ropeTypes.Plane; toward: V3 },
): Quaternion {
  const n = V(deck.n);
  if (n.y < LEVEL) {
    return pose.q;
  }
  const { mid } = standing(box, pose),
    near = 1 - Math.min(1, Math.max(0, (mid.dot(n) - deck.d - box.half[0]) / (2 * box.half[0]))),
    along = V(box.axes[0]).applyQuaternion(pose.q),
    level = along.clone().projectOnPlane(n);
  if (near <= 0) {
    return pose.q;
  }
  if (level.lengthSq() < 0.05) {
    level.copy(V(toward).sub(V(pose.at)).projectOnPlane(n));
  }
  if (level.lengthSq() < 1e-6) {
    level.set(0, 0, -1);
  }
  const q = new Quaternion().setFromUnitVectors(along, level.normalize()).multiply(pose.q),
    thin = V(box.axes[2]).applyQuaternion(q);
  // (the wide face down: the nearer of the two)
  const flat = new Quaternion().setFromUnitVectors(thin, thin.dot(n) < 0 ? n.clone().negate() : n).multiply(q);
  return pose.q.clone().slerp(flat, near);
}
