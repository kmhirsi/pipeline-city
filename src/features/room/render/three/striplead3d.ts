// The power strip's own lead (clutter3d.ts): out of the strip's west end along the tray's floor, up the inside of its back wall, over its top under
// the desk and down the building's column to a Swiss socket over the skirting (the glass is behind the rest of the desk). The plate, the plug and
// the cord are the machine's builders at the room's scale: a plate with a type 13 recess (swisssocket3d.ts `wallPlate`), a type 12 plug in it
// (plugs3d.ts `swissPlug`), a round cord that hangs from the tray to the plug with its slack in a hook under it (wires3d.ts). Plain scenery.
import { Group } from 'three';
import { rounded } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { relief } from '@/features/board/render/three/plugkit3d';
import { swissPlug, swissReal } from '@/features/board/render/three/plugs3d';
import { wallPlate } from '@/features/board/render/three/swisssocket3d';
import { cableMesh, hangPts } from '@/features/board/render/three/wires3d';
import type * as wiresTypes from '@/features/board/render/three/wires3d';
import { FLOOR_Y, PIER, TRAY } from './roomplan';

/** Room units per millimetre. */
const MM = 18.7;

type V3 = [number, number, number];

/** The lead: a three-core mains cord 6.6 mm thick, in the strip's black. */
const LEAD: wiresTypes.Look = { r: 62, base: '#131518', accent: null };
const TONE = 0x13_15_18;

/**
 * The socket: a single plate 88 mm square, its face `face` off the wall (the recess's depth and a little more), its middle `up` over the floor
 * and `x` east of the column's west edge. The cord comes down the wall `beside` east of the plate's middle, clear of the plate.
 */
const PLATE = { half: 44 * MM, face: 300, up: 3000, x: 1000, beside: 1040 } as const;

/** Where the lead starts: the strip's west end (`sx`), its bottom (layout y), its middle front to back, and the desk top's underside. */
export interface LeadFrom {
  sx: number;
  base: number;
  mid: number;
  under: number;
}

/** The plate on the column with its plug in it. Returns the plate's box and where the cord leaves the plug. */
function wallEnd(g: Group, at: { x: number; y: number }): { box: wiresTypes.Env['solids'][number]; exit: V3 } {
  const { half, face } = PLATE;
  wallPlate(g, {
    rect: { x: at.x - half, y: at.y - half, w: 2 * half, h: 2 * half },
    outlets: [at],
    face,
    k: MM,
    look: { plate: mat(0x2a_2d_32, { roughness: 0.4 }), black: mat(0x05_06_08, { roughness: 0.6 }) },
  });
  // (the plug's own frame: its head's mouth at z = -l, the cord leaving at 0; its earth pin down)
  const plug = swissPlug(swissReal(LEAD.r, TONE, MM));
  plug.body.position.set(at.x, -at.y, face + plug.l);
  g.add(plug.body);
  return {
    box: { min: [at.x - half, -at.y - half, 0], max: [at.x + half, -at.y + half, face] },
    exit: [at.x, -at.y, face + plug.l + 2],
  };
}

/** The strain relief where the lead leaves the strip's end, along -x. */
function stripEnd(g: Group, [x, y, z]: V3): void {
  const boot = relief(
    { z0: 0, z1: 16 * MM, r0: LEAD.r + 3 * MM, r1: LEAD.r + 0.5 * MM, pitch: 2 * MM, rib: 0.3 * MM },
    mat(TONE, { roughness: 0.55 }),
  );
  boot.rotation.y = -Math.PI / 2;
  boot.position.set(x, y, z);
  g.add(boot);
}

/**
 * The strip's lead and its socket. The cord is one piece: laid from the strip over the tray's back, then hung down the wall to the plug, which
 * stands out of the wall, so the cord comes to it from below in a hook.
 */
export function stripLead({ sx, base, mid, under }: LeadFrom): Group {
  const g = new Group(),
    t = TRAY,
    y0 = base - 22.5 * MM,
    at = { x: PIER.x0 + PLATE.x, y: FLOOR_Y - PLATE.up },
    cx = at.x + PLATE.beside,
    ry = under + t.drop - 200,
    back = 200;
  const plate = wallEnd(g, at);
  stripEnd(g, [sx, -y0, mid]);
  const laid: V3[] = [
    [sx, -y0, mid],
    [sx - 320, -y0, mid],
    [sx - 760, -(base - 75), mid],
    [cx, -(base - 75), t.z0 + 260],
    [cx, -ry, t.z0 + 260],
    [cx, -ry, back],
    [cx, -(ry + 490), back],
  ];
  // (it keeps off the floor, the wall, the tray and the plate)
  const env: wiresTypes.Env = {
    planes: [
      { n: [0, 1, 0], d: -FLOOR_Y },
      { n: [0, 0, 1], d: 20 },
    ],
    solids: [{ min: [t.x0, -(under + t.drop + t.h), t.z0], max: [t.x1, -(under + t.drop), t.z1] }, plate.box],
  };
  const hung = hangPts(
    { at: [cx, -(ry + 500), back], dir: [0, -1, 0] },
    { at: plate.exit, dir: [0, 0, 1] },
    { look: LEAD, env, slack: 1.05, extra: 1500, stiff: 0.6, n: 36, lead: LEAD.r * 4 },
  );
  g.add(cableMesh([...rounded(laid, 250), ...hung], LEAD));
  return g;
}
