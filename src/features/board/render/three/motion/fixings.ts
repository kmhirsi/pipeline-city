// What holds a part in its place and really moves when the part goes out or in (partmotion.ts): a card's thumbscrew, its slot's latch, an M.2
// stick's screw, a tray's grip, a drive's plugs. The builder of the model marks the group (`fixing`); the motion turns it (`workFixing`) while
// the part holds still. A fixing's group stands at its own hinge or axis, its meshes round it.
import { Euler, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { isMesh } from '@/core/render/three/nodes';
import { isInstanced } from '@/core/render/three/mergeable';
import type { Motion } from './types';

type InstancedMesh = threeTypes.InstancedMesh;
type Object3D = threeTypes.Object3D;
type V3 = readonly [number, number, number];

export interface Fixing {
  /** The socket it belongs to (`pcie0`): it moves with the part of that socket, also when it is the board's or the case's own. */
  of: string;
  /** Which of the motion's first holds works it (0 the first). */
  step?: number;
  /** How far it turns (rad) about its group's own x, y and z, and how far it backs out (layout units). */
  turn?: V3;
  slide?: V3;
  /** It springs back once the part is on its way: a latch, a grip. A screw stays out. */
  springs?: boolean;
  /** The group holds instanced copies (a cooler's four nuts): each is worked on its own axis, and starts this share of the hold after the one before it. */
  each?: number;
}

/** Instanced copies and the places they were built at. */
interface Copies {
  mesh: InstancedMesh;
  base: Matrix4[];
}

/** A fixing and the pose its group was built in. */
interface Held {
  f: Fixing;
  at: V3;
  rot: V3;
  copies: Copies[];
}

/** The instanced copies in a group, with their places. */
function copiesIn(o: Object3D): Copies[] {
  const out: Copies[] = [];
  o.traverse((x) => {
    if (isMesh(x) && isInstanced(x)) {
      const base = Array.from({ length: x.count }, (_, i) => {
        const m = new Matrix4();
        x.getMatrixAt(i, m);
        return m;
      });
      out.push({ mesh: x, base });
    }
  });
  return out;
}
const held = new WeakMap<Object3D, Held>();
const NONE: V3 = [0, 0, 0];

/** Mark a built group as a fixing (it stands at rest now). */
export function fixing<T extends Object3D>(o: T, f: Fixing): T {
  held.set(o, {
    f,
    at: [o.position.x, o.position.y, o.position.z],
    rot: [o.rotation.x, o.rotation.y, o.rotation.z],
    copies: f.each === undefined ? [] : copiesIn(o),
  });
  return o;
}

/** The fixings that work with the parts `objs` of the socket `slot`: the ones on the parts, and the socket's own under `root`. */
export function fixingsOf(root: Object3D, objs: readonly Object3D[], slot: string): Object3D[] {
  const out = new Set<Object3D>();
  root.traverse((o) => {
    if (slot !== '' && held.get(o)?.f.of === slot) {
      out.add(o);
    }
  });
  for (const part of objs) {
    part.traverse((o) => {
      if (held.has(o)) {
        out.add(o);
      }
    });
  }
  return [...out];
}

const ease = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** How long a sprung fixing takes to come back (s). */
const SPRING_SECONDS = 0.15;

/** How far a fixing is worked (0 at rest, 1 undone) `s` seconds along the way out of `m`: during its own hold; a sprung one is back soon after the part is off its seat. */
export function workedAt(
  m: Motion,
  s: number,
  f: Pick<Fixing, 'step' | 'springs'> & { share?: readonly [number, number] },
): number {
  const free = m.keys.findIndex((x) => x.hold !== true),
    holds = m.keys.slice(0, free === -1 ? m.keys.length : free),
    step = Math.min(f.step ?? 0, holds.length - 1);
  if (step < 0) {
    return 0;
  }
  const secs = holds.map((x) => x.sec),
    from = secs.slice(0, step).reduce((a, x) => a + x, 0),
    // (`share`: the part of its hold it is worked in, from and to)
    [a0, a1] = f.share ?? [0, 1],
    on = ease(((s - from) / (secs[step] ?? 1) - a0) / (a1 - a0));
  if (f.springs !== true) {
    return on;
  }
  const off = secs.reduce((a, x) => a + x, 0) + (m.keys[free]?.sec ?? 0);
  return on * (1 - ease((s - off) / SPRING_SECONDS));
}

const euler = new Euler(),
  turned = new Matrix4(),
  placed = new Matrix4();

/** Set the copies of a group as they stand `s` seconds along the way out of `m`, one after the other. */
function workEach({ f, copies }: Held, m: Motion, s: number): void {
  const gap = f.each ?? 0,
    turn = f.turn ?? NONE,
    slide = f.slide ?? NONE;
  for (const { mesh, base } of copies) {
    const long = 1 - gap * (base.length - 1);
    for (const [i, b] of base.entries()) {
      const k = workedAt(m, s, { ...f, share: [i * gap, i * gap + long] });
      turned.makeRotationFromEuler(euler.set(turn[0] * k, turn[1] * k, turn[2] * k));
      turned.setPosition(slide[0] * k, slide[1] * k, slide[2] * k);
      mesh.setMatrixAt(i, placed.multiplyMatrices(b, turned));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Set the fixings as they stand `s` seconds along the way out of `m`. */
export function workFixings(objs: readonly Object3D[], m: Motion, s: number): void {
  for (const o of objs) {
    const h = held.get(o);
    if (!h) {
      continue;
    }
    if (h.f.each !== undefined) {
      workEach(h, m, s);
      continue;
    }
    const k = workedAt(m, s, h.f),
      [tx, ty, tz] = h.f.turn ?? NONE,
      [sx, sy, sz] = h.f.slide ?? NONE;
    o.rotation.set(h.rot[0] + tx * k, h.rot[1] + ty * k, h.rot[2] + tz * k);
    o.position.set(h.at[0] + sx * k, h.at[1] + sy * k, h.at[2] + sz * k);
  }
}
