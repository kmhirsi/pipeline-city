// The HDMI plug (plugs3d.ts).
import { Group, Mesh, Path, Shape } from 'three';
import type * as threeTypes from 'three';
import { extrude, place, SEG } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { bootAt, box, boxes, keyed, loft, relief, taper } from './plugkit3d';
import { HDMI } from './plugspec3d';
import type * as specTypes from './plugspec3d';

type Tip = specTypes.HdmiFit['tip'];

/** The shell, from its open front (`zf`) to inside the boot (`zs`), its wall `t` thick. */
function shell({ w, h, cut }: Tip, { zf, zs, t }: { zf: number; zs: number; t: number }, m: threeTypes.Material): Mesh {
  const iw = w - 2 * t,
    ih = h - 2 * t,
    out = keyed(new Shape(), { w, h }, cut);
  out.holes.push(keyed(new Path(), { w: iw, h: ih }, Math.max(0.5, cut - t * 0.6)));
  const sg = extrude(out, { depth: zs - zf, bevelEnabled: false, curveSegments: SEG.curveFlat });
  sg.translate(0, 0, zf);
  return place(new Mesh(sg, m));
}

/** The insulator: solid behind the slot, the slot's walls ahead of it (its front 0.8 mm in from the shell's), the contacts on the slot's walls. */
function insulator(
  g: Group,
  { tip, k }: specTypes.HdmiFit,
  { zf, zs, t }: { zf: number; zs: number; t: number },
): void {
  const black = mat(0x05_06_08, { roughness: 0.7 }),
    goldM = mat(0xd4_af_5f, { metalness: 0.9, roughness: 0.3 });
  const iw = tip.w - 2 * t,
    ih = tip.h - 2 * t,
    sw = tip.w * 0.74,
    sh = Math.min(ih * 0.4, Math.max(2, 1.4 * k)),
    zi = zf + 0.8 * k,
    zd = zf + 7 * k,
    ahead = [zi, zd] as const;
  g.add(box({ x: [-iw / 2, iw / 2], y: [-ih / 2, ih / 2], z: [zd, zs] }, black));
  g.add(
    box({ x: [-iw / 2, iw / 2], y: [sh / 2, ih / 2], z: ahead }, black),
    box({ x: [-iw / 2, iw / 2], y: [-ih / 2, -sh / 2], z: ahead }, black),
  );
  g.add(
    box({ x: [-iw / 2, -sw / 2], y: [-sh / 2, sh / 2], z: ahead }, black),
    box({ x: [sw / 2, iw / 2], y: [-sh / 2, sh / 2], z: ahead }, black),
  );
  const pitch = sw / 10.5,
    cw = pitch * 0.45,
    ct = Math.max(0.6, 0.1 * k),
    cl = 4.5 * k,
    cz = zi + 0.6 * k + cl / 2,
    pins = [];
  for (let i = 0; i < 10; i++) {
    pins.push({ x: (i - 4.5) * pitch, y: sh / 2 - ct / 2, z: cz, sx: cw, sy: ct, sz: cl });
  }
  for (let i = 0; i < 9; i++) {
    pins.push({ x: (i - 4) * pitch, y: -sh / 2 + ct / 2, z: cz, sx: cw, sy: ct, sz: cl });
  }
  g.add(boxes(goldM, pins));
}

/** The boot's outline, drawn in by `bev` (the loft's roll puts it back): the shell's own shape, wide and flat, its two corners on the keyed side cut. */
function bootShape(k: number, bev: number): Shape {
  const B = HDMI.boot,
    x = (B.w / 2) * k - bev,
    y = (B.h / 2) * k - bev,
    c = B.cut * k - bev * 0.6,
    r = 1.6 * k - bev,
    s = new Shape();
  s.moveTo(-x + c, -y);
  s.lineTo(x - c, -y);
  s.lineTo(x, -y + c);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + c);
  s.lineTo(-x + c, -y);
  return s;
}

/** The boot with its grip ribs, the shoulder and the strain relief, `k` units a mm. */
function backEnd(g: Group, { k, cable }: specTypes.HdmiFit): void {
  const boot = mat(0x1d_1e_22, { roughness: 0.5 }),
    B = HDMI.boot,
    z1 = (-HDMI.l + HDMI.bare) * k,
    z2 = z1 + B.l * k,
    z3 = z2 + HDMI.neck * k,
    bev = 0.8 * k;
  g.add(loft(bootShape(k, bev), { sx: B.w1 / B.w, sy: B.h1 / B.h, z0: z1, z1: z2, bev }, boot));
  const ribs = [];
  for (let i = 0; i < 5; i++) {
    const z = z1 + (6 + i * 1.7) * k,
      { w, h } = bootAt(B, { z, z0: z1, z1: z2, b: k });
    for (const s of [-1, 1]) {
      ribs.push({ x: 0, y: (s * h) / 2, z, sx: w * 0.55, sy: 0.4 * k, sz: 0.6 * k });
    }
  }
  g.add(boxes(boot, ribs));
  // the shoulder draws the flat boot in to the round relief, and the relief to the cord
  const r0 = cable + 0.95 * k,
    neck = { w0: (B.w1 - 3) * k, h0: (B.h1 - 0.7) * k, w1: 2 * r0 + 0.6 * k, h1: 2 * r0 };
  g.add(taper(neck, { z0: z2 - 0.8 * k, z1: z3, r: 2.6 * k, bev: 0.5 * k }, boot));
  g.add(relief({ z0: z3 - 0.6 * k, z1: 0, r0, r1: cable + 0.25 * k, pitch: 1.6 * k, rib: 0.2 * k }, boot));
}

/**
 * An HDMI plug: the nickel-plated keyed shell, open at its front, the black insulator in it with the slot the socket's tongue goes into and the
 * 19 gold contacts (ten on the slot's top, nine on its floor); the slim moulded boot in the shell's own keyed shape, tapering back, grip ribs across
 * both broad faces; the shoulder and the short ribbed strain relief down to the cable.
 */
export function hdmiPlug(f: specTypes.HdmiFit): { body: Group; l: number } {
  const { k, tip } = f,
    l = HDMI.l * k,
    g = new Group();
  const nickel = mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.26 }),
    ends = { zf: -l - HDMI.in * k, zs: -l + 3 * k, t: 0.3 * k };
  g.add(shell(tip, ends, nickel));
  insulator(g, f, ends);
  backEnd(g, f);
  return { body: g, l };
}
