// Where the client keys lie on the desk: a loose heap in front of the PC case, each key on a place and turn of its own. Pure.
import { Prng } from '@/core/sim/prng';

/** The heap's area on the desk top (layout x, room z): in front of the case's west half, clear of the mug, the mouse and the case's foot. */
export const HEAP = { x0: -4300, x1: -1100, z0: 8500, z1: 10_700 } as const;
/** The most keys the heap draws: the queue's cap (`queueCap`, 10). The area holds no more keys loose (the heap test checks that each has a place). */
export const HEAP_MAX = 10;
/** A key's half length (its plug included) and half width, and the clear gap kept round each key. */
const HALF_L = 480,
  HALF_W = 115,
  GAP = 60;

/** A key's place on the desk: its centre (layout x, room z) and its turn about the vertical (rad; 0 points its plug east). */
export interface Slot {
  x: number;
  z: number;
  a: number;
}

/** The corners of a key at `s`, grown by `grow` on each side. */
function corners(s: Slot, grow: number): [number, number][] {
  const c = Math.cos(s.a),
    n = Math.sin(s.a),
    l = HALF_L + grow,
    w = HALF_W + grow;
  return [
    [l, w],
    [-l, w],
    [-l, -w],
    [l, -w],
  ].map(([u = 0, v = 0]) => [s.x + u * c - v * n, s.z + u * n + v * c]);
}

/** True when no axis of either key's box parts them: the two boxes, each grown by half the gap, overlap. */
function hits(p: Slot, q: Slot): boolean {
  const a = corners(p, GAP / 2),
    b = corners(q, GAP / 2);
  for (const ang of [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2]) {
    const ax = Math.cos(ang),
      az = Math.sin(ang);
    const pa = a.map(([x, z]) => x * ax + z * az),
      pb = b.map(([x, z]) => x * ax + z * az);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) {
      return false;
    }
  }
  return true;
}

/** True when the whole key at `s` lies inside the heap's area. */
const within = (s: Slot): boolean =>
  corners(s, 0).every(([x, z]) => x > HEAP.x0 && x < HEAP.x1 && z > HEAP.z0 && z < HEAP.z1);

/**
 * The heap's places, always the same (one seed): the first ones near its middle, the next ones further out, none on another. A candidate
 * that hits one already placed, or leaves the area, is thrown away.
 */
export function heapSlots(n = HEAP_MAX): Slot[] {
  const r = new Prng(0x5e_ed_11),
    cx = (HEAP.x0 + HEAP.x1) / 2,
    cz = (HEAP.z0 + HEAP.z1) / 2,
    out: Slot[] = [];
  for (let tries = 0; out.length < n && tries < 20_000; tries++) {
    const spread = Math.min(1, 0.3 + tries / 400),
      s = {
        x: cx + (r.next() + r.next() - 1) * spread * (HEAP.x1 - HEAP.x0) * 0.5,
        z: cz + (r.next() + r.next() - 1) * spread * (HEAP.z1 - HEAP.z0) * 0.5,
        a: r.next() * Math.PI * 2,
      };
    if (within(s) && out.every((o) => !hits(o, s))) {
      out.push(s);
    }
  }
  return out;
}

/** True when the keys at `p` and `q` would touch (each with half the gap round it). */
export const touching = hits;

/** The place of key `id`: a start from its id, then the next free one (`taken`: the places of the other keys). -1 when all are taken. */
export function slotFor(id: number, taken: ReadonlySet<number>, n = HEAP_MAX): number {
  const start = (Math.imul(id, 7) >>> 0) % n;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!taken.has(i)) {
      return i;
    }
  }
  return -1;
}
