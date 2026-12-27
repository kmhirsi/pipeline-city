// The laptop's charger cord (`laptop.ts`): a USB-C plug in the east side's back port, and a thin lead that lies on the desk to the grommet by the wall.
import { CatmullRomCurve3, Mesh, TubeGeometry, Vector3 } from 'three';
import { pvcMat } from '@/core/render/three/cordmats';
import { byDetail } from '@/core/render/three/detail';
import { SEG, place } from '@/core/render/three/geometry';
import { piece, sideways } from './body';
import { MM } from '../propUnits';
import { BODY, PORT } from './plan';
import type * as planTypes from './plan';
import { stack } from './rings';

/** The plug's length out of the port, the cord's radius (mm). */
const PLUG = 19,
  CORD = 1.7;

/**
 * The cord's way in the laptop's frame (mm): out of the plug, down onto the desk, back toward the wall along the lid's side, and in to the grommet
 * from the west, over its cap and down.
 */
export function cordPath(spot: planTypes.LaptopSpot, grommet: { x: number; z: number }): [number, number, number][] {
  const dx = (grommet.x - spot.x) / MM,
    dz = (grommet.z - spot.z) / MM,
    cos = Math.cos(spot.yaw),
    sin = Math.sin(spot.yaw);
  const to = [dx * cos - dz * sin, dx * sin + dz * cos] as const,
    from = [BODY.w / 2 + PLUG, PORT.z] as const,
    way = (k: number, m: number, y: number): [number, number, number] => [
      from[0] + (to[0] - from[0]) * k,
      y,
      from[1] + (to[1] - from[1]) * m,
    ];
  return [
    // (straight out of the plug, a soft sag down to the desk, one long bend to the wall)
    [from[0] - 2, PORT.y, from[1]],
    [from[0] + 10, PORT.y, from[1]],
    [from[0] + 26, PORT.y - 1.2, from[1] - 0.4],
    [from[0] + 44, PORT.y - 4, from[1] - 1.8],
    [from[0] + 62, PORT.y - 6.4, from[1] - 4.6],
    [from[0] + 80, CORD + 0.1, from[1] - 9],
    way(0.55, 0.4, CORD + 0.1),
    way(0.8, 0.78, CORD + 0.1),
    way(0.95, 1, CORD + 1.2),
    way(1, 1, -4),
  ];
}

/** The plug and the lead, in the laptop's frame. */
export function chargerCord(spot: planTypes.LaptopSpot, grommet: { x: number; z: number }): Mesh[] {
  const skin = pvcMat(0x2a_2d_32),
    seg = byDetail(SEG.cornerTight, SEG.cornerCoarse);
  const plug = stack(
    { w: 6, d: 11.6, r: 2.9 },
    [{ y: 0.15 }, { y: PLUG - 6 }, { y: PLUG - 3, inset: 0.5 }, { y: PLUG, inset: 1.1 }],
    { seg },
  );
  const line = new CatmullRomCurve3(
      cordPath(spot, grommet).map((p) => new Vector3(...p)),
      false,
      'centripetal',
    ),
    lead = new TubeGeometry(line, byDetail(56, 28), CORD, byDetail(SEG.part, SEG.cord))
      .toNonIndexed()
      .scale(MM, MM, MM);
  lead.deleteAttribute('uv');
  return [piece(plug, skin, sideways(1, PORT.z)), place(new Mesh(lead, skin))];
}
