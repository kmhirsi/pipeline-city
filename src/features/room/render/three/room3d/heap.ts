// The client keys on the desk: a loose heap in front of the PC case, one key a waiting job (`heapkeys.ts` says which lie there and how). One mesh draws
// them all, each key a run of its corners, and a second one the soft shadows under them. A click anywhere on the heap takes the next key.
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { rectBox, shadowBlob } from '@/core/render/three/geometry';
import { seeThrough, tag, unseen } from '@/core/render/three/pick';
import { keyGeos, keyMat } from '../usbkey/model';
import { HEAP, heapSlots } from './heapslots';
import { shadeOf } from './heapshade';
import type { Lay, Pose } from './heappose';
import type { Build, KeyLook, TypedArray, RoomParts, Slot } from './types';

/** The heap: its group (the pick's id is on it), its two meshes, its unseen pick box, its places, the desk top's height. */
export interface KeyHeap {
  g: Group;
  keys: Mesh<BufferGeometry, MeshStandardMaterial>;
  shade: Mesh<BufferGeometry, MeshBasicMaterial>;
  hit: Mesh;
  slots: readonly Slot[];
  top: number;
  lying: Lay[];
  /** The keys are drawn with all their detail; else from afar. */
  near: boolean;
  /** Where the last keys that landed stood as they did: they settle from there. */
  landed: Map<number, Pose>;
  /** How each key looks (`KeyLook`), of those the room knows. */
  looks: Map<number, KeyLook>;
}

/** How high the pick box stands over the desk: the heap lies up to three keys deep. */
const HIT_H = 520;

/** The heap's parts, with no key on it. */
export function makeHeap(top: number): KeyHeap {
  const keys = new Mesh(joined([]), keyMat()),
    shade = new Mesh(
      shadeOf(new BufferGeometry(), [], top),
      new MeshBasicMaterial({ map: shadowBlob(), color: 0, transparent: true, depthWrite: false, vertexColors: true }),
    );
  keys.name = 'heap keys';
  keys.castShadow = true;
  keys.receiveShadow = true;
  // (its corners move as the keys settle: the shadows follow)
  shade.name = 'heap shade';
  shade.renderOrder = -1;
  return {
    g: new Group().add(keys),
    keys,
    shade: seeThrough(shade),
    hit: new Mesh(),
    slots: heapSlots(),
    top,
    lying: [],
    near: false,
    landed: new Map(),
    looks: new Map(),
  };
}

/** The heap on the desk, empty, and its pick box over its area (`room.keys` holds both). */
export function buildHeap(b: Build): void {
  const { room, R, ys } = b,
    h = makeHeap(-ys),
    clear = new MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    box = { x: HEAP.x0, y: ys - HIT_H, w: HEAP.x1 - HEAP.x0, h: HIT_H };
  h.hit = unseen(tag(rectBox(box, HEAP.z0, HEAP.z1, clear), 'tray'));
  h.g = tag(h.g, 'tray');
  h.g.name = 'key heap';
  h.g.visible = false;
  h.shade.visible = false;
  // (the box comes after the heap: the outline and the anchors find the heap's group first)
  room.keys.add(h.g, h.hit, h.shade);
  room.heap = h;
  room.keys.name = 'keys';
  R.add(room.keys);
}

/** The corners' attributes, and how many numbers each has. */
const SIZES = { position: 3, normal: 3, uv: 2, _pc: 3, _prm: 2 } as const;
type Name = keyof typeof SIZES;
const NAMES = ['position', 'normal', 'uv', '_pc', '_prm'] as const satisfies readonly Name[];

const numbers = (g: BufferGeometry, name: Name): ArrayLike<number> => g.getAttribute(name).array;
function attrOf(g: BufferGeometry, name: Name): BufferAttribute {
  const a = g.getAttribute(name);
  if (!(a instanceof BufferAttribute)) {
    throw new TypeError(`the heap's ${name} is not its own`);
  }
  return a;
}
const cornersOf = (g: BufferGeometry): number => g.getAttribute('position').count;

/** Every key's corners in one mesh, still in their own frames (`stand` puts them in their places). */
function joined(parts: readonly BufferGeometry[]): BufferGeometry {
  const out = new BufferGeometry(),
    all = parts.reduce((n, g) => n + cornersOf(g), 0),
    index = new Uint32Array(parts.reduce((n, g) => n + (g.index?.count ?? 0), 0));
  for (const name of NAMES) {
    const to = new Float32Array(all * SIZES[name]);
    let at = 0;
    for (const g of parts) {
      to.set(numbers(g, name), at);
      at += cornersOf(g) * SIZES[name];
    }
    out.setAttribute(name, new BufferAttribute(to, SIZES[name]));
  }
  let [i, first] = [0, 0];
  for (const g of parts) {
    for (const v of g.index?.array ?? []) {
      index[i++] = first + v;
    }
    first += cornersOf(g);
  }
  return out.setIndex(new BufferAttribute(index, 1));
}

const turn = new Matrix4(),
  ONE = new Vector3(1, 1, 1);

/** Write the triples of `from`, turned by `turn` (and moved: `by` 1), into `to` from its number `at` on. */
function turned(from: ArrayLike<number>, { to, at }: { to: TypedArray; at: number }, by: 0 | 1): void {
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = turn.elements;
  for (let n = 0; n < from.length; n += 3) {
    const [u, v, w] = [from[n] ?? 0, from[n + 1] ?? 0, from[n + 2] ?? 0];
    to[at + n] = a * u + d * v + g * w + by * x;
    to[at + n + 1] = b * u + e * v + h * w + by * y;
    to[at + n + 2] = c * u + f * v + i * w + by * z;
  }
}

/** Put the keys that `moves` names in their places: their corners, and which way those look. */
function stand(h: KeyHeap, moves: (k: Lay) => boolean): void {
  const g = h.keys.geometry,
    [pos, nor] = [attrOf(g, 'position'), attrOf(g, 'normal')];
  let first = 0;
  for (const k of h.lying) {
    const src = keyGeos(k.look, h.near).all,
      many = cornersOf(src) * 3;
    if (moves(k)) {
      turn.compose(k.at.p, k.at.q, ONE);
      turned(numbers(src, 'position'), { to: pos.array, at: first }, 1);
      turned(numbers(src, 'normal'), { to: nor.array, at: first }, 0);
      // (only these keys' corners go to the card again)
      pos.addUpdateRange(first, many);
      nor.addUpdateRange(first, many);
    }
    first += many;
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  shadeOf(h.shade.geometry, h.lying, h.top);
}

/** The box and the ball round the heap, for the view's cull, the outline and the anchors. */
function bound(h: KeyHeap): void {
  h.keys.geometry.computeBoundingBox();
  h.keys.geometry.computeBoundingSphere();
}

/** The heap's mesh again, for the keys that lie there now. */
function rebuildHeap(h: KeyHeap): void {
  h.keys.geometry.dispose();
  h.keys.geometry = joined(h.lying.map((k) => keyGeos(k.look, h.near).all));
  h.shade.geometry.dispose();
  h.shade.geometry = new BufferGeometry();
  stand(h, () => true);
  bound(h);
}

/**
 * Draw the keys that lie on the heap and name the heap for the pick: `id` (the next key's, or 'tray' when none can be taken). The pick box stays: a
 * click on the empty heap opens the queue's card.
 */
export function drawHeap(h: KeyHeap, lying: Lay[], id: string): void {
  const same = lying.length === h.lying.length && lying.every((k, i) => k.id === h.lying[i]?.id);
  h.lying = lying;
  if (!same) {
    rebuildHeap(h);
  }
  tag(h.g, id);
  tag(h.hit, id);
  h.g.visible = lying.length > 0;
  h.shade.visible = h.g.visible;
}

/** How fast a key settles (a second), and how near its rest it is there. */
const SETTLE = 16,
  THERE = 0.6;
const off = ({ at, rest }: Lay): boolean => at.p.distanceTo(rest.p) > THERE || at.q.angleTo(rest.q) > 0.002;

/** The keys whose hold went from under them settle: a step of `dt` seconds. */
export function settleHeap(h: KeyHeap, dt: number): void {
  const falls = h.lying.filter((k) => off(k));
  h.keys.userData['live'] = falls.length > 0;
  if (falls.length === 0) {
    return;
  }
  const s = 1 - Math.exp(-SETTLE * dt);
  for (const { at, rest } of falls) {
    at.p.lerp(rest.p, s);
    at.q.slerp(rest.q, s);
    if (at.p.distanceTo(rest.p) <= THERE) {
      at.p.copy(rest.p);
      at.q.copy(rest.q);
    }
  }
  stand(h, (k) => falls.includes(k));
  if (!falls.some((k) => off(k))) {
    bound(h);
  }
}

/** The screen pixels a key's length takes for its detail to show, and to go again (the gap keeps it from flickering between the two). */
const NEAR_PX = 74,
  FAR_PX = 58,
  LONG = 1300;

/** The heap's detail for a camera: `px` is the screen pixels a unit takes there. */
export function heapDetail({ heap: h }: Pick<RoomParts, 'heap'>, px: number): void {
  const near = LONG * px > (h?.near === true ? FAR_PX : NEAR_PX);
  if (h && near !== h.near) {
    h.near = near;
    rebuildHeap(h);
  }
}
