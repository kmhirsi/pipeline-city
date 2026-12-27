/* oxlint-disable import/max-dependencies -- the rear of a supply uses the kits of the fan, the plug and the case */
// The rear end of a server's supply (docs/render/rack.md "Inside a server"): its face with the PC's fan (`fans3d.ts`) under a wire guard, the mouth of the PC's
// inlet (`psuform3d.ts`), a handle that folds, a latch, its light. All that a server which nobody opened shows of a supply. Its own frame: x across from its east
// side, y up from its foot, z out of its face (0).
import { Group, Mesh, TorusGeometry, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { SEG, place, rounded, tube, withLow } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { perforated, shapeOf, slab } from '../casekit3d';
import { circle } from '../cooler/kit';
import { fanPart } from '../fans3d';
import { mouth } from '../psuform3d';
import { block, corners, face, settled } from './kit';
import type * as kitTypes from './kit';
import { SUPPLY, mm } from './plan';
import { INLET_AT, SUPPLY_Y } from './ports';
import { supplyForm } from './tiers';

/** Its fan: its frame, its middle from the east side, how deep it is. */
export const FAN = { size: 36, x: 21, d: 26 } as const;
const INLET = { ...INLET_AT, w: 28, h: 20 };
/** Its status light: the middle in its frame (mm), and its radius. */
export const SUPPLY_LAMP = { x: SUPPLY.w - 4.4, y: 33.6, r: 1.5, z: 0.9 } as const;
/** The handle: its pins' height, its reach when it is folded out (rad from flat against the face). */
export const HANDLE = { y: 6, up: 28.4, out: 1.42 } as const;

/** The C14 mouth's outline at the inlet's middle, in the rear's plane (`mouth` gives it as (z, y)). */
const mouthAt = (e: number): Vector2[] =>
  mouth({ y: -mm(INLET.y), z: mm(INLET.x) }, e).map((p) => new Vector2(p.x, p.y));

/** The inlet: its flange with the mouth through it, the dark floor and the three pins. */
function inlet(g: Group, L: kitTypes.Looks): void {
  const { x, y, w, h } = INLET,
    flange = shapeOf(corners([x - w / 2, x + w / 2], [y - h / 2, y + h / 2]), [mouthAt(0)]);
  g.add(slab(flange, 0, mm(1.6), L.plastic), block({ x: [x - 13, x + 13], y: [y - 9, y + 9], z: [-16, -15] }, L.dark));
  for (const [px, py] of [
    [x - 7, y - 2.4],
    [x + 7, y - 2.4],
    [x, y + 3],
  ] as const) {
    g.add(block({ x: [px - 0.9, px + 0.9], y: [py - 2, py + 2], z: [-15, 0.4] }, L.bright));
  }
}

/** The honeycomb over the fan of the finest supply: a punched sheet, more open than the rings, in a dark frame. */
function honeycomb(g: Group): void {
  const { x } = FAN,
    y = SUPPLY.h / 2;
  perforated(g, face([x - 17.4, x + 17.4], [y - 17.4, y + 17.4]), {
    z: mm(0.6),
    kind: 'hex',
    pitch: mm(3.6),
    tone: 0x3a_3d_44,
    metal: 0.6,
  });
}

/** The wire guard over the fan's hole: three rings on a cross. */
function rings(g: Group, L: kitTypes.Looks): void {
  const { h } = SUPPLY,
    { x } = FAN;
  for (const r of [5.5, 11, 16.2]) {
    const ring = withLow(
        new TorusGeometry(mm(r), mm(0.5), 4, SEG.drum),
        () => new TorusGeometry(mm(r), mm(0.5), 3, SEG.smallDisc),
      ),
      wire = place(new Mesh(ring, L.bright));
    wire.position.set(mm(FAN.x), mm(h / 2), mm(0.5));
    g.add(wire);
  }
  g.add(
    block({ x: [x - 18, x + 18], y: [h / 2 - 0.5, h / 2 + 0.5], z: [0, 0.9] }, L.bright),
    block({ x: [x - 0.5, x + 0.5], y: [h / 2 - 18, h / 2 + 18], z: [0, 0.9] }, L.bright),
  );
}

/** The rear face: its plate, the guard over the fan's hole (`fine`: the honeycomb), the inlet, the ears of the handle. */
export function rearFace(g: Group, L: kitTypes.Looks, fine = false): void {
  const { w, h } = SUPPLY,
    hole = circle({ x: mm(FAN.x), y: mm(h / 2) }, mm(17.2), 32),
    behindInlet = corners([INLET.x - 13, INLET.x + 13], [INLET.y - 9, INLET.y + 9]),
    outer = shapeOf(corners([0, w], [0.6, h - 0.6]), [hole, behindInlet]);
  g.add(slab(outer, -mm(1), 0, fine ? L.satin : L.steel, mm(0.3)));
  if (fine) {
    honeycomb(g);
  } else {
    rings(g, L);
  }
  inlet(g, L);
  for (const ex of [1.2, 38.6]) {
    g.add(block({ x: [ex, ex + 2], y: [HANDLE.y - 2.4, HANDLE.y + 2.4], z: [0, 4.6] }, L.satin));
  }
}

/** The handle on its pins (the origin), up against the face over the fan. */
export function handle(L: kitTypes.Looks): Group {
  const g = new Group(),
    pts = rounded(
      [
        [mm(4), 0, mm(2.6)],
        [mm(4), mm(HANDLE.up), mm(2.6)],
        [mm(37.8), mm(HANDLE.up), mm(2.6)],
        [mm(37.8), 0, mm(2.6)],
      ],
      mm(5),
      SEG.cornerTight,
    );
  g.position.set(0, mm(HANDLE.y), 0);
  g.add(tube(pts, { r: mm(1.6), sides: SEG.rod, segs: 16 }, L.satin));
  return settled(g);
}

/** The latch: a coloured lever by the inlet, pressed toward the handle; its tooth holds the supply in its bay. `fine`: it is bronze, so that nobody mixes the two kinds. */
export function latch(L: kitTypes.Looks, fine = false): Group {
  const g = new Group(),
    x = SUPPLY.w - 7.4,
    m = fine ? mat(0xb0_6a_2c, { metalness: 0.4, roughness: 0.45 }) : L.touch;
  g.add(
    block({ x: [x, x + 5.6], y: [3, 21], z: [0.2, 2.4] }, m, 0.7),
    block({ x: [x, x + 5.6], y: [16, 21], z: [2, 9.6] }, m, 0.8),
    block({ x: [x + 5.4, x + 7.2], y: [6, 11], z: [-7, -3] }, m),
  );
  return settled(g);
}

/** The fan as the tail shows it. */
const fanAt = (): threeTypes.Group => {
  const { root } = fanPart({ size: 40, tier: 0 }, mm(FAN.size), { depth: mm(10), level: 2 });
  root.position.set(mm(FAN.x), mm(SUPPLY.h / 2), -mm(7));
  return root;
};

/** The rear face of a supply, its handle and its latch: what a server that nobody opened shows of it. */
export function supplyTail(L: kitTypes.Looks, visual?: string): Group {
  const g = new Group(),
    { fine } = supplyForm(visual);
  rearFace(g, L, fine);
  g.add(fanAt(), handle(L), latch(L, fine));
  return g;
}
/** The place of the supply `k` (0 the lower one) in a server `d` deep: its frame faces the server's rear. */
export function supplySpot(g: threeTypes.Object3D, k: 0 | 1, d: number): void {
  g.rotation.y = Math.PI;
  g.position.set(mm(SUPPLY.x + SUPPLY.w), mm(SUPPLY_Y[k]), -mm(d + 0.6));
}
