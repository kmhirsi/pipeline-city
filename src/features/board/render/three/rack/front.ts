// A server's front (docs/render/rack.md): its plate with the two banks of drive bays, the intake, the maker's badge, the buttons and a USB port, a handle on each
// ear. The drives' faces are `caddy.ts`, the lights `lamps.ts`.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum, rounded, tube } from '@/core/render/three/geometry';
import { badgeTex, decal, perforated, shapeOf, slab, thumbscrews } from '../casekit3d';
import { decalMat } from '../pcbmask3d';
import { block, corners, face, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { Captive } from './moving';
import { BAYS, EARS, HOLE, SERVER, mm } from './plan';

/** The part of the front beside the banks. */
const SIDE = { x0: 67, x1: 211 };
/** The two buttons beside the badge (their middles, mm), each in its ring of light: power, and the one that lights the server up to find it. */
export const BUTTONS = {
  power: { x: SIDE.x1 - 12, y: 14.2, r: 4.3 },
  find: { x: SIDE.x1 - 28, y: 14.2, r: 2.9 },
} as const;
/** The light that says the server is well. */
export const HEALTH = { x: SIDE.x1 - 37, y: 14.2 } as const;

/** The plate, ear to ear, open over the two banks. */
function plate(g: Group, L: kitTypes.Looks): void {
  const half = EARS.w / 2,
    holes = BAYS.x.map((x) => corners([x - 0.6, x + BAYS.n * BAYS.pitch + 0.6], [BAYS.y0 - 0.8, BAYS.y1 + 0.8])),
    outer = corners([-half, half], [0, SERVER.h]);
  g.add(slab(shapeOf(outer, holes), 0, mm(EARS.t), L.front, mm(0.4)));
}

/** Beside the banks: the intake, and under it the badge, the USB port and the buttons. */
function side(g: Group, L: kitTypes.Looks): void {
  const { x0, x1 } = SIDE,
    z = mm(EARS.t);
  perforated(g, face([x0, x1], [25, BAYS.y1]), {
    z: z + 1,
    kind: 'hex',
    pitch: mm(4.6),
    tone: 0x2a_2d_32,
    metal: 0.35,
    rough: 0.5,
  });
  const badge = badgeTex('server', 512, 128, 'hako', '#d6d9de', null, '#131518', { h: 0.7 });
  g.add(decal(face([x0, x0 + 56], [7, 21]), z + 1, decalMat(badge, { metal: 0.3, rough: 0.5 })));
  // the USB port: its shell, the dark mouth, the tongue
  const u = x1 - 66;
  g.add(
    block({ x: [u, u + 14], y: [11, 17.6], z: [EARS.t, EARS.t + 0.6] }, L.bright),
    block({ x: [u + 0.7, u + 13.3], y: [11.7, 16.9], z: [EARS.t + 0.6, EARS.t + 0.7] }, L.dark),
    block({ x: [u + 1.4, u + 12.6], y: [12.2, 14.2], z: [EARS.t + 0.7, EARS.t + 1] }, L.touch),
  );
  for (const { x, y, r } of Object.values(BUTTONS)) {
    const at = { x: mm(x), y: -mm(y) };
    g.add(
      drum({ ...at, z0: z, z1: z + mm(0.6), r: mm(r + 2), sides: SEG.drum }, L.satin),
      drum({ ...at, z0: z, z1: z + mm(1.8), r: mm(r), sides: SEG.drum }, L.plastic),
    );
  }
}

/** A handle on an ear: a round bar bent out of the plate and back, over the ear's thumbscrew. */
function handle(side1: 1 | -1, L: kitTypes.Looks): threeTypes.Mesh {
  const x = mm(side1 * (HOLE.x - 0.6)),
    out = mm(31),
    pts = rounded(
      [
        [x, mm(11), mm(EARS.t)],
        [x, mm(11), out],
        [x, mm(SERVER.h - 11), out],
        [x, mm(SERVER.h - 11), mm(EARS.t)],
      ],
      mm(9),
      SEG.cornerTight,
    );
  return tube(pts, { r: mm(2.9), sides: SEG.rod, segs: 18 }, L.satin);
}

/** The front in the server's frame, on its ears' plate, without its drives. */
export function serverFront(L: kitTypes.Looks): Group {
  const g = new Group();
  g.name = 'server front';
  plate(g, L);
  side(g, L);
  g.add(handle(-1, L), handle(1, L));
  // (the plate's return round the front, where the chassis begins)
  const lip = { x: [SERVER.w / 2 - 4, SERVER.w / 2] as const, y: [0, SERVER.h] as const, z: [-14, 0] as const };
  g.add(block(lip, L.front), block(mirrored(lip), L.front));
  return g;
}

/** The thumbscrews through the ears: they turn by themselves. */
export function earScrews(L: kitTypes.Looks): Captive {
  const spots = [-1, 1].map((s) => ({ x: mm(s * HOLE.x), y: mm(SERVER.h / 2), z: mm(EARS.t) }));
  return new Captive(spots, thumbscrews(spots, 'z+', mm(4.4), mm(9), L.bright));
}

/** What closes the banks behind the drives' faces while no drive is out: nothing of the cage is built yet. */
export function bankBack(L: kitTypes.Looks): Group {
  const g = new Group();
  for (const x of BAYS.x) {
    g.add(decal(face([x - 1, x + BAYS.n * BAYS.pitch + 1], [BAYS.y0 - 1, BAYS.y1 + 1]), -1, L.dark));
  }
  return settled(g);
}
