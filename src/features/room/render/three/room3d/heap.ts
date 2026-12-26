// The client keys on the desk: a loose heap in front of the PC case, one key a waiting job (`heapslots.ts` places them). Three instanced
// meshes draw them all: the white shells, the caps in their workload's colour, the plugs. A click anywhere on the heap takes the next key.
import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { rectBox, softBox } from '@/core/render/three/geometry';
import { noStandIn } from '@/core/render/three/lightmapmix';
import { mat } from '@/core/render/three/materials';
import { tag, unseen } from '@/core/render/three/pick';
import { PAPER } from '../palette';
import { HEAP, HEAP_MAX, heapSlots } from './heapslots';
import { KEY_W } from './consts';
import type { Build, BufferGeometry, RoomParts, Slot } from './types';

/** A key's thickness: it lies flat on the desk, its centre this high over the top. */
const KEY_T = 120;

/** The heap: its group (the pick's id is on it), its three instanced meshes, its unseen pick box, its places, the desk top's height. */
export interface KeyHeap {
  g: Group;
  parts: InstancedMesh[];
  hit: Mesh;
  slots: Slot[];
  top: number;
}

/** A mesh's geometry moved to where the mesh is and laid flat (the key's length along x, its plug east, its width along z). */
function flat(o: Mesh): BufferGeometry {
  const g = o.geometry.clone();
  g.translate(o.position.x, o.position.y, o.position.z);
  g.rotateX(-Math.PI / 2);
  o.geometry.dispose();
  return g;
}

/** The key's three pieces, centred on the key, in the key's own frame: the shell, the cap at the back, the metal plug at the front. */
export function keyGeos(): BufferGeometry[] {
  const w = KEY_W,
    h = KEY_T / 2,
    none = mat(0xff_ff_ff);
  const out = [
    flat(softBox({ x: -480, y: -w / 2, w: 740, h: w }, -h, h, none, 40)),
    flat(softBox({ x: -492, y: -w / 2 - 6, w: 130, h: w + 12 }, -h - 6, h + 6, none, 40)),
    // (a USB-A plug, 12 x 4.5 mm)
    flat(rectBox({ x: 250, y: -138, w: 230, h: 276 }, -51, 51, none)),
  ];
  none.dispose();
  return out;
}

/**
 * The pieces' materials: the shell (the room's paper white: a new colour would add one to the room's palette), the cap (white: each key's
 * instance colour paints it), the plug's steel. None takes the window's stand-in light: the desk under the heap is baked in shade.
 */
export const keyMats = (): MeshStandardMaterial[] =>
  [
    mat(PAPER, { roughness: 0.35 }),
    mat(0xff_ff_ff, { roughness: 0.55 }),
    mat(0xb9_ba_bf, { metalness: 0.8, roughness: 0.3 }),
  ].map((m) => noStandIn(m));

/** The pieces of every key model, built with the first one: a key that is thrown away frees their buffers, and the next one loads them again. */
let pieces: BufferGeometry[] | null = null;

/** One key as a model of its own (in the air, in the port): the heap's three pieces as plain meshes, its cap in `col`. */
export function keyModel(col: string): Group {
  const g = new Group(),
    mats = keyMats();
  mats[1]?.color.set(col);
  pieces ??= keyGeos();
  for (const [i, geo] of pieces.entries()) {
    const o = new Mesh(geo, mats[i]);
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
  }
  return g;
}

/** The heap on the desk, empty, and its pick box over its area (`room.keys` holds both). */
export function buildHeap(b: Build): void {
  const { room, R, ys } = b,
    mats = keyMats(),
    g = tag(new Group(), 'tray'),
    parts = keyGeos().map((geo, i) => new InstancedMesh(geo, mats[i], HEAP_MAX));
  for (const p of parts) {
    p.count = 0;
    p.castShadow = true;
    p.frustumCulled = false; // (its bounds are the first key's: the heap draws as a whole)
    g.add(p);
  }
  // (the caps have their instance colours from the start: with the first key they would become another program)
  parts[1]?.setColorAt(0, new Color());
  const clear = new MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    hit = tag(rectBox({ x: HEAP.x0, y: ys - 260, w: HEAP.x1 - HEAP.x0, h: 260 }, HEAP.z0, HEAP.z1, clear), 'tray');
  g.name = 'key heap';
  // (the box comes after the heap: the outline and the anchors find the heap's group first)
  room.keys.add(g, unseen(hit));
  room.heap = { g, parts, hit, slots: heapSlots(), top: -ys };
  room.keys.name = 'keys';
  R.add(room.keys);
}

/** Key `slot`'s place and turn on the desk (3D). */
export function slotPose(h: KeyHeap, slot: number): { p: Vector3; q: Quaternion } {
  const s = h.slots[slot] ?? { x: HEAP.x0, z: HEAP.z0, a: 0 };
  return {
    p: new Vector3(s.x, h.top + KEY_T / 2 + 6, s.z),
    q: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -s.a),
  };
}

/**
 * Draw the keys that lie on the heap (`lying`: each one's place and cap colour) and name the heap for the pick: `id` (the next key's, or
 * 'tray' when none can be taken). The pick box stays: a click on the empty heap opens the queue's card.
 */
export function drawHeap(room: RoomParts, lying: readonly { slot: number; col: string }[], id: string): void {
  const h = room.heap;
  if (!h) {
    return;
  }
  const m = new Matrix4(),
    one = new Vector3(1, 1, 1),
    col = new Color();
  for (const [i, k] of lying.slice(0, HEAP_MAX).entries()) {
    const { p, q } = slotPose(h, k.slot);
    m.compose(p, q, one);
    for (const part of h.parts) {
      part.setMatrixAt(i, m);
    }
    h.parts[1]?.setColorAt(i, col.set(k.col));
  }
  for (const part of h.parts) {
    part.count = Math.min(lying.length, HEAP_MAX);
    part.instanceMatrix.needsUpdate = true;
    if (part.instanceColor) {
      part.instanceColor.needsUpdate = true;
    }
    // (three measures instances once and keeps it: the empty heap's bounds would stay, and no pointer or flight would find a key)
    part.computeBoundingBox();
    part.computeBoundingSphere();
  }
  tag(h.g, id);
  tag(h.hit, id);
  h.g.visible = lying.length > 0;
}
