// The large parts of an open supply (docs/render/rack.md "The gear"): the switch's own supply and the battery supply's power board are built with them. The PC's
// supply is a shut box, so these were not there: a transformer, a choke on a ring core, an electrolytic can that stands, a finned plate with its transistors.
// Board space: x east, y north, z up off the board, a part's place given as its layout point (`boardkit.ts` `at`), in mm.
import { Mesh, TorusGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG, at, boxes, drum, mat, mm, place, softBox } from './parts';

interface Spot {
  x: number;
  y: number;
}

const COPPER = 0xc0_79_3a,
  SLEEVE = 0x16_29_4d,
  FERRITE = 0x2a_2d_32,
  TAPE = 0xd4_af_5f;
const steel = (): threeTypes.Material => mat(0x95_9a_a3, { metalness: 0.7, roughness: 0.42 }),
  bright = (): threeTypes.Material => mat(0xb9_ba_bf, { metalness: 0.85, roughness: 0.32 });
export const copperMat = (): threeTypes.Material => mat(COPPER, { metalness: 0.85, roughness: 0.34 });

/** An electrolytic can, `r` by `h`: its sleeve, the bright top with its vent cross. */
export function can(g: threeTypes.Group, { x, y }: Spot, { r, h }: { r: number; h: number }): void {
  const c = { x: mm(x), y: mm(y) };
  g.add(
    drum({ ...c, z0: 0, z1: mm(h), r: mm(r), sides: SEG.post }, mat(SLEEVE, { roughness: 0.5 })),
    drum({ ...c, z0: mm(h), z1: mm(h + 0.3), r: mm(r * 0.86), sides: SEG.post }, bright()),
  );
}

/** A choke: copper wire wound on a ring core that stands on its edge, `r` its radius. */
export function choke(g: threeTypes.Group, { x, y }: Spot, r: number): void {
  const n = 18,
    ring = new TorusGeometry(mm(r * 0.72), mm(r * 0.24), SEG.thinTube, SEG.drum),
    loop = new TorusGeometry(mm(r * 0.29), mm(r * 0.05), SEG.thinTube, SEG.midRound),
    core = place(new Mesh(ring, mat(0x3f_5a_48, {}))),
    m = copperMat();
  core.rotation.x = Math.PI / 2;
  core.position.set(mm(x), -mm(y), mm(r));
  g.add(core);
  for (let k = 0; k < n; k++) {
    // (two windings, a gap between them at the top and at the foot)
    const a = ((k < n / 2 ? k + 1 : k + 2) / (n + 2)) * Math.PI * 2 + Math.PI / 2,
      wire = place(new Mesh(loop, m));
    wire.position.set(mm(x + Math.cos(a) * r * 0.72), -mm(y), mm(r + Math.sin(a) * r * 0.72));
    // (its axis along the core there)
    wire.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(-Math.sin(a), 0, Math.cos(a)));
    g.add(wire);
  }
}

/** A transformer on its ferrite core: the taped winding between the core's two halves, the bobbin's pins. */
export function transformer(
  g: threeTypes.Group,
  { x, y }: Spot,
  { w, d, h }: { w: number; d: number; h: number },
): void {
  const core = mat(FERRITE, { roughness: 0.7, metalness: 0.2 });
  g.add(
    softBox(at(x, y, { w: w * 0.98, d: d * 0.72 }), mm(h * 0.1), mm(h * 0.9), mat(TAPE, { roughness: 0.55 }), mm(1.6)),
    softBox(at(x, y, { w: w * 1.02, d: d * 0.16 }), mm(h * 0.42), mm(h * 0.56), mat(0xd6_d1_c2, {}), mm(0.4)),
    softBox(at(x, y, { w: w * 0.5, d }), mm(h * 0.06), mm(h), core, mm(0.6)),
    softBox(at(x, y, { w: w * 1.08, d }), mm(0), mm(h * 0.12), mat(0x13_15_18, {}), mm(0.4)),
  );
}

/** An aluminium plate with its fins on top, `w` along x, and `n` transistors screwed to its face. */
export function sinkPlate(g: threeTypes.Group, { x, y }: Spot, { w, h, n }: { w: number; h: number; n: number }): void {
  g.add(softBox(at(x, y, { w, d: 2.4 }), 0, mm(h), steel(), mm(0.3)));
  const fins = Math.max(2, Math.round(h / 4.4));
  g.add(
    boxes(
      steel(),
      Array.from({ length: fins }, (_, k) => ({
        x: mm(x),
        y: -mm(y - 3.6),
        z: mm(h - 0.6 - k * 4),
        sx: mm(w),
        sy: mm(5),
        sz: mm(1),
      })),
    ),
  );
  for (let k = 0; k < n; k++) {
    const tx = x - w / 2 + ((k + 0.5) * w) / n;
    g.add(
      softBox(at(tx, y + 3.4, { w: 10, d: 4.4 }), mm(5), mm(19), mat(0x13_15_18, { roughness: 0.6 }), mm(0.4)),
      drum({ x: mm(tx), y: mm(y + 3), z0: mm(19), z1: mm(22), r: mm(2), sides: SEG.part }, bright()),
    );
  }
}
