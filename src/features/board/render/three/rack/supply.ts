// A server's supply: a slim unit that slides in from the rear, with a 40 mm fan (`fans3d.ts`), a C14 inlet (the PC supply's own mouth, `psuform3d.ts`), a
// handle and a latch. Its frame: x across from its west side, y up from its foot, z from its rear face (0) into the server (-d), so it faces +z.
import { Group, Mesh, TorusGeometry, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum, extrude, place, rounded, tube } from '@/core/render/three/geometry';
import { decalTop, perforated, shapeOf } from '../casekit3d';
import { fanPart } from '../fans3d';
import { decalMat } from '../pcbmask3d';
import { mouth } from '../psuform3d';
import { ratingLabel } from '../psulabel3d';
import { block, face } from './kit';
import type * as kitTypes from './kit';
import { SUPPLY, mm } from './plan';
import { INLET_AT } from './ports';

const WATTS = 800,
  FAN = { size: 36, x: 21 },
  INLET = { ...INLET_AT, w: 28, h: 20 };

/** The C14 mouth's outline at the inlet's middle, in the rear's plane (`mouth` gives it as (z, y)). */
const mouthAt = (e: number): Vector2[] =>
  mouth({ y: -mm(INLET.y), z: mm(INLET.x) }, e).map((p) => new Vector2(p.x, p.y));

/** The inlet: its flange with the mouth through it, the dark floor and the three pins. */
function inlet(g: Group, L: kitTypes.Looks): void {
  const { x, y, w, h } = INLET,
    r = face([x - w / 2, x + w / 2], [y - h / 2, y + h / 2]),
    corners = [
      [r.x, -r.y],
      [r.x + r.w, -r.y],
      [r.x + r.w, -r.y - r.h],
      [r.x, -r.y - r.h],
    ] as const;
  const plate = extrude(
    shapeOf(
      corners.map(([a, b]) => new Vector2(a, b)),
      [mouthAt(0)],
    ),
    {
      depth: mm(1.6),
      bevelEnabled: false,
      curveSegments: SEG.holeCurve,
    },
  );
  g.add(place(new Mesh(plate, L.plastic)), block({ x: [x - 13, x + 13], y: [y - 9, y + 9], z: [0, 0.2] }, L.dark));
  for (const [px, py] of [
    [x - 7, y - 2.4],
    [x + 7, y - 2.4],
    [x, y + 3],
  ] as const) {
    g.add(block({ x: [px - 0.9, px + 0.9], y: [py - 2, py + 2], z: [0.2, 1.3] }, L.bright));
  }
}

/** The rear face: the fan behind its bars, the inlet, the light, the handle and the latch. */
function rearFace(g: Group, L: kitTypes.Looks, light: threeTypes.Material): void {
  const { w, h } = SUPPLY,
    fan = fanPart({ size: 40, tier: 0 }, mm(FAN.size), { depth: mm(10), level: 1 }).root;
  fan.position.set(mm(FAN.x), mm(h / 2), mm(1));
  g.add(fan);
  // the wire guard: three rings on a cross
  for (const r of [5, 10.5, 16]) {
    const ring = new TorusGeometry(mm(r), mm(0.5), SEG.ringTubeLow, SEG.drum),
      wire = place(new Mesh(ring, L.bright));
    wire.position.set(mm(FAN.x), mm(h / 2), mm(7));
    g.add(wire);
  }
  g.add(
    block({ x: [FAN.x - 18, FAN.x + 18], y: [h / 2 - 0.5, h / 2 + 0.5], z: [6.4, 7.2] }, L.bright),
    block({ x: [FAN.x - 0.5, FAN.x + 0.5], y: [h / 2 - 18, h / 2 + 18], z: [6.4, 7.2] }, L.bright),
  );
  inlet(g, L);
  g.add(
    drum({ x: mm(w - 5), y: -mm(34), z0: 0, z1: mm(1), r: mm(1.4), sides: SEG.part }, light),
    block({ x: [w - 6, w - 1.5], y: [4, 16], z: [0, 9] }, L.touch, 1),
  );
  const bar: [number, number, number][] = [
    [mm(3), mm(4), 0],
    [mm(3), mm(4), mm(17)],
    [mm(3), mm(h - 4), mm(17)],
    [mm(3), mm(h - 4), 0],
  ];
  const pts = rounded(bar, mm(5), SEG.cornerTight);
  g.add(tube(pts, { r: mm(1.7), sides: SEG.frameBar, segs: 16 }, L.satin));
}

/** The supply. `light`: its status light's material. */
export function supply(L: kitTypes.Looks, light: threeTypes.Material): Group {
  const g = new Group(),
    { w, h, d } = SUPPLY;
  g.add(block({ x: [0, w], y: [0.6, h - 0.6], z: [-d, 0] }, L.steel, 0.8));
  rearFace(g, L, light);
  // its rating label on top, its intake at the front end
  const label = decalMat(ratingLabel('psu-basic', WATTS), { rough: 0.55 });
  g.add(decalTop(-mm(h - 0.6) - 3, mm(8), mm(w - 8), -mm(d - 60), -mm(d - 60 - 40), label));
  const vents = new Group();
  perforated(vents, face([4, w - 4], [5, h - 5]), { z: 1, kind: 'hex', pitch: mm(4), tone: 0x4e_53_60 });
  vents.rotation.y = Math.PI;
  vents.position.set(mm(w), 0, -mm(d));
  g.add(vents);
  return g;
}
