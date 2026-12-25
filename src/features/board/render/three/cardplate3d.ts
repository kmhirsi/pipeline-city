// A GPU's bracket plate, and the thumbscrew that holds any card's bracket (cardbracket3d.ts).
import { Group, InstancedMesh, Mesh } from 'three';
import type * as threeTypes from 'three';
import { rectBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { NIC_BRACKET_X } from '../layout/layout';
import * as spec from './cardspec3d';
import { thumbscrews, wallX } from './casekit3d';
import type * as casekit3dTypes from './casekit3d';
import { OUT_TOP, outputHoles } from './gpu3d';
import { fixing } from './motion/fixings';

/**
 * A GPU's bracket, lying (the plate's y its depth, its z its height, the PCB's underside at `zP`): the plate with the outputs' openings, a hair
 * larger than their shells (`outputHoles`), and exhaust slots cut through it, across it past the outputs and beside them, away from the PCB.
 */
export function gpuBracket(
  at: { y0: number; zP: number },
  plate: casekit3dTypes.Span,
  m: threeTypes.MeshStandardMaterial,
): threeTypes.Mesh {
  const { y0, zP } = at,
    { z0 } = plate,
    { MM } = spec,
    ports = outputHoles(y0, zP),
    vents: casekit3dTypes.Span[] = [...ports],
    past = y0 + OUT_TOP + 3 * MM,
    side = Math.min(...ports.map((p) => p.z0)) - 3 * MM;
  // (the slots stay on the cooler's side of the PCB: under its underside)
  for (let y = past; y < plate.y1 - 120; y += 64) {
    vents.push({ y0: y - 16, y1: y + 16, z0: z0 + 70, z1: zP - 26, r: 14 });
  }
  if (side - (z0 + 70) > 120) {
    for (let y = y0 + 120; y < past - 80; y += 64) {
      vents.push({ y0: y - 16, y1: y + 16, z0: z0 + 70, z1: side, r: 14 });
    }
  }
  return wallX(NIC_BRACKET_X, NIC_BRACKET_X + spec.BRACKET_T, plate, vents, m);
}

/** How far in from the bracket's edge its thumbscrew stands, and how far it backs out (layout units). */
const EAR = 90,
  BACKED = 120;

/** Kit parts at one spot, the origin, as plain meshes: the machine's merge makes them one (it leaves instanced copies out). */
function single(kit: Group): Group {
  const out = new Group(),
    pieces = [...kit.children]; // (each leaves the kit as it goes over)
  for (const m of pieces) {
    if (m instanceof InstancedMesh) {
      const one = new Mesh(m.geometry, m.material);
      one.castShadow = m.castShadow;
      one.receiveShadow = m.receiveShadow;
      m.dispose();
      out.add(one);
    } else {
      out.add(m);
    }
  }
  return out;
}

/**
 * The thumbscrew that holds a bracket's fold to the case, on a small ear of the fold inside the wall. The card lies: `y` is the fold's far face
 * (layout y), where the screw's head looks, and `zHi` the bracket's edge. It turns out before the card goes, and in after it came
 * (`motion/fixings.ts`).
 */
export function bracketScrew(
  { y, zHi }: { y: number; zHi: number },
  steel: threeTypes.Material,
): threeTypes.Object3D[] {
  const x = NIC_BRACKET_X + 38,
    z = zHi - EAR,
    ear = rectBox({ x: x - 48, y: y - 20, w: 100, h: 20 }, z - 60, z + 60, steel);
  const bolt = mat(0x9a_9d_a4, { metalness: 0.85, roughness: 0.35 }),
    screw = single(thumbscrews([{ x: 0, y: 0, z: 0 }], 'y-', 44, 70, bolt));
  screw.position.set(x, -y, z);
  return [ear, fixing(screw, { of: '', turn: [0, 3 * Math.PI, 0], slide: [0, -BACKED, 0] })];
}
