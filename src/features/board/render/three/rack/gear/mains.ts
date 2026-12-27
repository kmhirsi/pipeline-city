// The mains connectors of the rack: the C14 inlet and the C13 outlet of a device, and the two plugs of a power lead (IEC 60320). The mouth is the PC supply's own
// (`psuform3d.ts`), the moulding the PC's plugs' (`plugkit3d.ts`). A plug stands in its socket's frame: the mouth's middle at the origin, +z out of the socket.
import { Group, Mesh, Vector2 } from 'three';
import type * as threeTypes from 'three';
import type { V3 } from '@/core/render/three/rope';
import { SEG, block, box, extrude, face, mm, mouth, place, pvcMat, relief, shapeOf, softBox, taper } from './parts';
import type * as partsTypes from './parts';
import { POWER_R } from './rearlanes';

/** Where a connector's middle is on a face that looks along +z (mm). */
interface At {
  x: number;
  y: number;
}
/** A plug, and where its cable leaves it (units, the plug's frame). */
export interface Plug {
  body: Group;
  exit: { at: V3; dir: V3 };
}

/** The flange round a mouth: across and tall (mm). */
const FLANGE = { w: 28, h: 20 } as const;
/** The radius of a power lead (mm). */
export const LEAD_R = POWER_R;
/** How far the C14 plug's cable leaves off the outlet's face, and the angled C13 plug's off the inlet's (mm). */
const C14_OUT = 44;
const C13 = { out: 24, side: 34 } as const;

/** The mouth's outline round a point, grown by `e` mm. */
const mouthAt = ({ x, y }: At, e: number): Vector2[] =>
  mouth({ y: -mm(y), z: mm(x) }, mm(e)).map((p) => new Vector2(p.x, p.y));

/** A plate `depth` thick on the face z = 0, its outline first and then its holes. */
const solid = ([outline = [], ...holes]: Vector2[][], depth: number, m: threeTypes.Material): Mesh => {
  const g = extrude(shapeOf(outline, holes), { depth, bevelEnabled: false, curveSegments: SEG.holeCurve });
  return place(new Mesh(g, m));
};

/** The flange with the mouth through it, on the face z = 0, and the dark behind. */
function flange(g: Group, at: At, L: partsTypes.Looks): void {
  const { x, y } = at,
    r = face([x - FLANGE.w / 2, x + FLANGE.w / 2], [y - FLANGE.h / 2, y + FLANGE.h / 2]);
  const corners = [
    new Vector2(r.x, -r.y),
    new Vector2(r.x + r.w, -r.y),
    new Vector2(r.x + r.w, -r.y - r.h),
    new Vector2(r.x, -r.y - r.h),
  ];
  g.add(
    solid([corners, mouthAt(at, 0)], mm(1.6), L.plastic),
    block({ x: [x - 13, x + 13], y: [y - 9, y + 9], z: [0, 0.2] }, L.dark),
  );
}

/** A C14 inlet: its flange, the dark mouth, the three pins. */
export function inlet(g: Group, at: At, L: partsTypes.Looks): void {
  flange(g, at, L);
  for (const [dx, dy] of [
    [-7, -2.4],
    [7, -2.4],
    [0, 3],
  ] as const) {
    const [x, y] = [at.x + dx, at.y + dy];
    g.add(block({ x: [x - 0.9, x + 0.9], y: [y - 2, y + 2], z: [0.2, 1.3] }, L.bright));
  }
}

/** A C13 outlet: its flange, the moat that takes the plug's shroud, the island with the three slots. */
export function outlet(g: Group, at: At, L: partsTypes.Looks): void {
  flange(g, at, L);
  g.add(solid([mouthAt(at, -2.6)], mm(1.5), L.plastic));
  for (const [dx, dy] of [
    [-7, -2],
    [7, -2],
    [0, 2.2],
  ] as const) {
    const [x, y] = [at.x + dx, at.y + dy];
    g.add(block({ x: [x - 1.1, x + 1.1], y: [y - 2.4, y + 2.4], z: [1.5, 1.6] }, L.dark));
  }
}

/** The plug of a strip's end of a lead, C14: its shroud in the outlet, the grip in the lead's colour, the two tabs that lock it, the relief. */
export function c14Plug(tone: number): Plug {
  const g = new Group(),
    m = pvcMat(tone),
    dark = pvcMat(0x13_15_18);
  const size = { w0: mm(27.5), h0: mm(19), w1: mm(21), h1: mm(15) };
  g.add(
    softBox(face([-12, 12], [-7.5, 7.5]), mm(-3), mm(2), dark, mm(1)),
    taper(size, { z0: mm(1.6), z1: mm(30), r: mm(3.4), bev: mm(1) }, m),
    relief({ z0: mm(29), z1: mm(C14_OUT), r0: mm(5.6), r1: mm(LEAD_R + 0.4), pitch: mm(3), rib: mm(0.5) }, m),
  );
  for (const s of [-1, 1]) {
    // (the locks: a slider in each side, pressed to let the plug go)
    g.add(box({ x: [mm(s * 13 - 1.6), mm(s * 13 + 1.6)], y: [mm(-3.4), mm(3.4)], z: [mm(3), mm(17)] }, dark));
  }
  return { body: g, exit: { at: [0, 0, mm(C14_OUT)], dir: [0, 0, 1] } };
}

/** The plug of a device's end, an angled C13: short off the inlet, its lead leaves along +x. */
export function c13Plug(tone: number): Plug {
  const g = new Group(),
    m = pvcMat(tone),
    mid = C13.out / 2;
  g.add(
    softBox(face([-10.5, 10.5], [-6.4, 6.4]), mm(-3), mm(2), pvcMat(0x13_15_18), mm(1)),
    softBox(face([-13, 16], [-9.5, 9.5]), mm(1.6), mm(C13.out), m, mm(3)),
  );
  for (const k of [0, 1, 2]) {
    g.add(box({ x: [mm(-8 + k * 5), mm(-6.4 + k * 5)], y: [mm(-6), mm(6)], z: [mm(C13.out), mm(C13.out + 0.5)] }, m));
  }
  const cone = relief({ z0: 0, z1: mm(C13.side - 15), r0: mm(6), r1: mm(LEAD_R + 0.4), pitch: mm(3), rib: mm(0.5) }, m),
    turned = new Group();
  turned.add(cone);
  turned.rotation.y = Math.PI / 2;
  turned.position.set(mm(15), 0, mm(mid));
  g.add(turned);
  return { body: g, exit: { at: [mm(C13.side), 0, mm(mid)], dir: [1, 0, 0] } };
}
