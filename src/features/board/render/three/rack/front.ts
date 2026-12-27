// A server's front (docs/render/rack.md): sixteen drive carriers in two banks, each with its vents, its lever and its two lights; the intake, the maker's
// badge, the power button and a USB port beside them; a handle on each ear.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum, rounded, tube } from '@/core/render/three/geometry';
import { glowMat } from '../fans3d';
import { badgeTex, decal, perfMat, perforated } from '../casekit3d';
import { decalMat } from '../pcbmask3d';
import { earPlate } from './ears';
import { block, face, mirrored } from './kit';
import type * as kitTypes from './kit';
import { BAYS, EARS, HOLE, SERVER, mm } from './plan';

type Lamp = threeTypes.MeshStandardMaterial;

/** The lights of a server: what says it runs, and the drives' work in three groups that flicker each at its own time. */
export interface ServerLights {
  power: Lamp;
  work: Lamp[];
}

const GREEN = 0x58_e0_8a,
  CYAN = 0x3b_e3_ff,
  /** The faces: the front plate, a carrier's face, its lever, its release tab (mm before the ears' back). */
  Z = { plate: EARS.t, carrier: 4.6, lever: 8.4, tab: 9.8 },
  /** The part of the front beside the banks. */
  SIDE = { x0: 67, x1: 211 };

/** The banks' bays, west to east: the west side of each. */
const bayXs = (): number[] => BAYS.x.flatMap((x) => Array.from({ length: BAYS.n }, (_, k) => x + k * BAYS.pitch));

/** A carrier in its bay: its face with the vents under its lever, the release tab, the two lights between them. */
function carrier(
  g: Group,
  x: number,
  look: { L: kitTypes.Looks; vent: threeTypes.Material; power: Lamp; work: Lamp },
): void {
  const { L } = look,
    x0 = x + 0.5,
    x1 = x + BAYS.pitch - 0.5,
    foot = { x: [x0 + 1.4, x1 - 1.4] as const, y: [BAYS.y0 + 4, BAYS.y0 + 35] as const };
  g.add(
    block({ x: [x0, x1], y: [BAYS.y0, BAYS.y1], z: [Z.plate, Z.carrier] }, L.plastic, 0.7),
    decal(face(foot.x, foot.y), mm(Z.carrier) + 1, L.dark),
    decal(face(foot.x, foot.y), mm(Z.carrier) + 5, look.vent),
    block({ x: [x0 + 2.2, x1 - 2.2], y: [BAYS.y0 + 42, BAYS.y1 - 2], z: [Z.carrier, Z.lever] }, L.satin, 0.9),
    block({ x: [x0 + 3.4, x1 - 3.4], y: [BAYS.y1 - 11, BAYS.y1 - 4], z: [Z.lever, Z.tab] }, L.touch, 0.5),
  );
  const y = [BAYS.y0 + 37.2, BAYS.y0 + 39.6] as const,
    z = [Z.carrier, Z.carrier + 0.5] as const;
  g.add(block({ x: [x0 + 2.8, x0 + 5.4], y, z }, look.power), block({ x: [x1 - 5.4, x1 - 2.8], y, z }, look.work));
}

/** The two banks of carriers, a dark gap round each carrier. */
function banks(g: Group, L: kitTypes.Looks, lights: ServerLights): void {
  const w = BAYS.pitch - 3.8,
    vent = perfMat('hex', mm(w), mm(31), mm(3), 0x2a_2d_32, { metal: 0.3, rough: 0.55 });
  for (const x of BAYS.x) {
    const well = { x: [x - 1, x + BAYS.n * BAYS.pitch + 1] as const, y: [BAYS.y0 - 1, BAYS.y1 + 1] as const };
    g.add(decal(face(well.x, well.y), mm(Z.plate) + 1, L.dark));
  }
  for (const [k, x] of bayXs().entries()) {
    // (a prime step scatters the three groups over the banks)
    const work = lights.work[((k * 7) % 5) % lights.work.length] ?? lights.power;
    carrier(g, x, { L, vent, power: lights.power, work });
  }
}

/** Beside the banks: the intake, and under it the badge, the USB port and the power button in its ring of light. */
function side(g: Group, L: kitTypes.Looks, lights: ServerLights): void {
  const { x0, x1 } = SIDE,
    z = mm(Z.plate);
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
  const u = x1 - 52;
  g.add(
    block({ x: [u, u + 14], y: [11, 17.6], z: [Z.plate, Z.plate + 0.6] }, L.bright),
    block({ x: [u + 0.7, u + 13.3], y: [11.7, 16.9], z: [Z.plate + 0.6, Z.plate + 0.7] }, L.dark),
    block({ x: [u + 1.4, u + 12.6], y: [12.2, 14.2], z: [Z.plate + 0.7, Z.plate + 1] }, L.touch),
  );
  const at = { x: mm(x1 - 12), y: -mm(14.2) };
  g.add(
    drum({ ...at, z0: z, z1: z + mm(0.8), r: mm(6.4), sides: SEG.drum }, L.satin),
    drum({ ...at, z0: z, z1: z + mm(1), r: mm(5.2), sides: SEG.drum }, lights.power),
    drum({ ...at, z0: z, z1: z + mm(1.8), r: mm(4.3), sides: SEG.drum }, L.plastic),
  );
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
  return tube(pts, { r: mm(2.9), sides: SEG.rod, segs: 28 }, L.satin);
}

/** The lights, out. */
export const serverLights = (): ServerLights => ({
  power: glowMat(GREEN),
  work: [glowMat(CYAN), glowMat(CYAN), glowMat(CYAN)],
});

/** The front in the server's frame, on its ears' plate. */
export function serverFront(L: kitTypes.Looks, lights: ServerLights): Group {
  const g = new Group();
  g.name = 'server front';
  earPlate(g, SERVER.h, L);
  banks(g, L, lights);
  side(g, L, lights);
  g.add(handle(-1, L), handle(1, L));
  // (the plate's return round the front, where the chassis begins)
  const lip = { x: [SERVER.w / 2 - 4, SERVER.w / 2] as const, y: [0, SERVER.h] as const, z: [-14, 0] as const };
  g.add(block(lip, L.front), block(mirrored(lip), L.front));
  return g;
}
