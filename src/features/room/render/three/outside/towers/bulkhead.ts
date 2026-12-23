// A roof's bulkhead over its stair and lift (`roof.ts` places it first, the largest), and near the window what goes with it: its flashing
// and coping, its door on a step under a lamp, a louvre on its side, the aerials on its top. And the roof's second lamp, on a post.
import { Color, CylinderGeometry } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { GRID, rng } from '../plan';
import { inset, Kind, sized, Wide } from './basics';
import { Grille, onWall } from './grille';
import type { Mass } from './mass';
import { flashing, lampColor, midOf } from './roofing';
import type * as roofingTypes from './roofing';
import type { Rect, V3 } from './types';

type Roof = roofingTypes.Roof;

/** A bulkhead placed, before it is built: its rect and its top's height. */
export interface Bulk {
  r: Rect;
  top: number;
}

/** A dish aerial, turned up to the south sky. */
const DISH = new CylinderGeometry(0.4, 0.12, 0.16, SEG.smallDisc).toNonIndexed().rotateX(0.9);
const STEEL = 0x4a_4e_52;

/** The bulkhead's place on the roof and its height, or none on a roof with no room. */
export function bulkAt({ y, rand, place }: Roof): Bulk | null {
  const r = place(4 + rand() * 4, 4 + rand() * 3);
  return r ? { r, top: y + 3.4 + rand() * 1.5 } : null;
}

/** Where the lamp over a bulkhead's door hangs. */
export function doorLamp({ y }: Roof, { r }: Bulk): V3 {
  return [(r.x0 + r.x1) / 2, y + 2.72, r.z1 + 0.3];
}

/** Near, a bulkhead's flashing; the steel door over the flashing's sill, in a frame, its lever; a step up to it; a lamp over it under a canopy; and a paved way to it. */
function door({ m, r, y, rand }: Roof, head: Rect, light: number): void {
  const [cx, cz] = midOf(head);
  const at = (x0: number, x1: number, out: number): Rect => ({
    x0: cx + x0,
    x1: cx + x1,
    z0: head.z1,
    z1: head.z1 + out,
  });
  flashing(m, head, { y, h: 0.28, out: true });
  m.set(0x74_78_7c, Kind.Plain).box(at(-0.66, 0.66, 0.07), [y + 0.26, y + 2.5], { top: true });
  m.set(0x2b_30_33, Kind.Plain).box(at(-0.52, 0.52, 0.1), [y + 0.33, y + 2.4], { top: true });
  m.set(0xb5_b8_ba, Kind.Plain).box(
    { x0: cx + 0.26, x1: cx + 0.42, z0: head.z1 + 0.1, z1: head.z1 + 0.16 },
    [y + 1.22, y + 1.27],
    {
      top: true,
    },
  );
  m.set(0x9c_98_90, Kind.Plain).box(at(-0.8, 0.8, 0.62), [y, y + 0.18], { top: true });
  m.set(0x3a_3d_40, Kind.Plain).box(at(-0.15, 0.15, 0.13), [y + 2.6, y + 2.84], { top: true });
  m.set(lampColor(light), Kind.Led, { look: [0, 0, 0, 0], refl: 0.85 }).box(
    { x0: cx - 0.11, x1: cx + 0.11, z0: head.z1 + 0.13, z1: head.z1 + 0.145 },
    [y + 2.63, y + 2.81],
  );
  m.set(0x7d_81_86, Kind.Plain).box(at(-0.9, 0.9, 0.6), [y + 2.94, y + 3.02], { top: true });
  m.set(0xa3_9f_96, Kind.Plain).box(
    rand() < 0.5
      ? { x0: r.x0 + 0.3, x1: head.x0, z0: cz - 0.5, z1: cz + 0.5 }
      : { x0: cx - 0.5, x1: cx + 0.5, z0: head.z1 + 0.62, z1: r.z1 - 0.3 },
    [y, y + 0.07],
    { top: true },
  );
}

/** A thin bar (a mast, a boom, an aerial's element) round its middle, its size s: it holds a pixel's width far off. */
function bar(m: Mass, mid: V3, s: V3): void {
  const [x, y, z] = mid;
  m.set(0x9d_a2_a8, Kind.Plain, { look: [x, y, z, s[1] > s[0] && s[1] > s[2] ? Wide.Across : Wide.All] }).box(
    sized([x, z], [s[0], s[2]]),
    [y - s[1] / 2, y + s[1] / 2],
    { top: true },
  );
}

/**
 * The aerials on a bulkhead's top, from their own stream (the roof's plant keeps its places): a mast, most often; near, its boom, and close
 * by the boom's elements; or near, a dish on its stub. A far roof keeps the mast: the skyline's fine lines.
 */
function aerials({ m, b, fine, close }: Roof, { r, top }: Bulk): void {
  const more = rng(b.seed * 13 + 5),
    x = r.x0 + 0.7 + more() * (r.x1 - r.x0 - 1.4),
    z = r.z0 + 0.7 + more() * (r.z1 - r.z0 - 1.4),
    pick = more(),
    h = 2.6 + more() * 3.2;
  if (pick < 0.5) {
    bar(m, [x, top + h / 2, z], [0.07, h, 0.07]);
    if (fine) {
      bar(m, [x, top + h - 0.35, z], [1.5, 0.04, 0.04]);
    }
    for (let i = 0, n = close ? 5 : 0; i < n; i++) {
      bar(m, [x - 0.66 + i * 0.33, top + h - 0.35, z], [0.03, 0.03, 1.05 - i * 0.13]);
    }
  } else if (fine && pick < 0.8) {
    bar(m, [x, top + 0.45, z], [0.08, 0.9, 0.08]);
    m.set(0x8f_93_97, Kind.Plain).shape(DISH, [x, top + 0.95, z + 0.1]);
  }
}

/** A bulkhead over the roof's stair and lift under its coping, its aerials, and near, its door under its lamp (`light`) and a louvre on its side toward the window. */
export function bulkhead(roof: Roof, bulk: Bulk, light: number): void {
  const { m, y, b, fine } = roof,
    { r: head, top } = bulk,
    shade = new Color(b.frame).lerp(new Color(0x9a_96_8e), 0.6);
  m.set(shade, Kind.Plain).box(head, [y, top], { top: true });
  m.set(shade.clone().multiplyScalar(1.12), Kind.Plain).box(inset(head, -0.1), [top - 0.16, top + 0.03]);
  m.ring(inset(head, -0.1), 0.34, top + 0.03);
  aerials(roof, bulk);
  if (!fine) {
    return;
  }
  door(roof, head, light);
  // (the side wall the window sees: the avenue runs between them)
  const west = (head.x0 + head.x1) / 2 > GRID.av0,
    x = west ? head.x0 : head.x1,
    zs = [(head.z0 + head.z1) / 2 - 0.7, (head.z0 + head.z1) / 2 + 0.7] as const;
  onWall(
    m,
    {
      feet: west
        ? [
            [x, zs[0]],
            [x, zs[1]],
          ]
        : [
            [x, zs[1]],
            [x, zs[0]],
          ],
      ys: [y + 1.5, y + 2.4],
    },
    { c: shade.clone().multiplyScalar(0.9), g: Grille.Louvre },
  );
}

/** The roof's second lamp's place, from its own stream: under a post's head, on a roof large enough, near the window; or none. */
export function postAt({ y, b, large, fine, place }: Roof): V3 | null {
  const q = fine && large > 0 ? place(1.2, 1.2, rng(b.seed * 17 + 3)) : null;
  return q ? [(q.x0 + q.x1) / 2, y + 2.8, q.z1 - 0.2] : null;
}

/** The post of the roof's second lamp: a slim post, its arm toward the window, the head on it and the head's lit lens over the lamp's place `at`. */
export function post({ m, y }: Roof, [x, top, z]: V3, light: number): void {
  m.set(STEEL, Kind.Plain, { look: [x, 0, z - 0.5, Wide.Across] }).box(
    sized([x, z - 0.5], [0.09, 0.09]),
    [y, top + 0.3],
    {
      top: true,
    },
  );
  m.set(STEEL, Kind.Plain).box({ x0: x - 0.035, x1: x + 0.035, z0: z - 0.5, z1: z - 0.1 }, [top + 0.2, top + 0.27], {
    top: true,
  });
  m.box(sized([x, z], [0.4, 0.24]), [top + 0.12, top + 0.24], { top: true });
  m.set(lampColor(light), Kind.Led, { look: [0, 0, 0, 0], refl: 0.85 }).box(sized([x, z], [0.3, 0.16]), [
    top + 0.04,
    top + 0.12,
  ]);
}
