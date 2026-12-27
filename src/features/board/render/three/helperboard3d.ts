/* oxlint-disable import/max-dependencies -- one board: its geometry, its parts and its copper */
// The boards of the helper slot's two modules and what stands on them (`helper3d.ts` puts them together): their looks, the plug under them, the
// chips' legs, the coprocessor's cavity with its bond wires, and the mask over the routed copper (`helpergeo.ts`).
import { BoxGeometry, TorusGeometry } from 'three';
import type * as threeTypes from 'three';
import { instanced, rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { LANE_PITCH, LEG, laneOf, lidRect } from '@/features/helper/render/helpergeo';
import type * as helpergeoTypes from '@/features/helper/render/helpergeo';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import { HELPER_CONTACTS, HELPER_PITCH, helperConn } from '../layout/pins';
import { MM, passiveRow } from './pcbkit3d';
import type * as pcbkit3dTypes from './pcbkit3d';
import type * as pcbcopper3dTypes from './pcbcopper3d';
import { maskTop } from './pcbmask3d';
import type * as pcbmask3dTypes from './pcbmask3d';
import { arc } from './pcbshape3d';
import { gullWing } from './tpmboard3d';

type Geo = helpergeoTypes.HelperGeo;

/** A module's look: its mask and the copper under it, the marking of each chip, the words on its silkscreen. */
interface HelperLook {
  mask: number;
  art: { mask: string; trace: string; pad: string };
  marks: readonly (readonly string[])[];
  name: string;
}

const SRAM = ['SIGIL SR-64', '8Kx8 -12'] as const;
export const HELPER_LOOK: Record<helpergeoTypes.HelperKind, HelperLook> = {
  cache: {
    mask: 0x16_29_4d,
    art: { mask: '#16294d', trace: '#20386a', pad: '#d4af5f' },
    marks: [['SIGIL CT-32', 'TAG 1Kx2 WAY', 'TWN 2644'], SRAM, SRAM, SRAM, SRAM],
    name: 'CACHE 32K',
  },
  fpu: {
    mask: 0x13_15_18,
    art: { mask: '#131518', trace: '#20242b', pad: '#d4af5f' },
    marks: [['SIGIL', 'FP-32', 'MATHS', 'TWN 2645']],
    name: 'MATHS FP-32',
  },
};

const CORNER_R = 14;

/** The module's outline: a rectangle with rounded corners. */
export function helperOutline(r: Rect): [number, number][] {
  const c = CORNER_R,
    [x0, y0, x1, y1] = [r.x + c, r.y + c, r.x + r.w - c, r.y + r.h - c];
  return [
    ...arc({ x: x0, y: y0, r: c }, [Math.PI, Math.PI * 1.5], 3),
    ...arc({ x: x1, y: y0, r: c }, [-Math.PI / 2, 0], 3),
    ...arc({ x: x1, y: y1, r: c }, [0, Math.PI / 2], 3),
    ...arc({ x: x0, y: y1, r: c }, [Math.PI / 2, Math.PI], 3),
  ];
}

/** The plug under the module: it drops into the open middle of the board's connector (`helperSocket`), a gold blade to each contact along both its long sides. */
export function helperPlug(
  g: threeTypes.Group,
  r: Rect,
  { z0, z1, blade }: { z0: number; z1: number; blade: number },
): void {
  const c = helperConn(r),
    nose = { x: c.x + 23, y: c.y + 14, w: c.w - 46, h: c.h - 28 },
    black = mat(0x1d_1e_22, { roughness: 0.5 });
  g.add(rectBox(nose, z0, blade, black), softBox(c, blade, z1, black, 4));
  const blades = [-1, 1].flatMap((s) =>
    Array.from({ length: HELPER_CONTACTS }, (_, k) => ({
      x: nose.x + nose.w / 2 + (s * nose.w) / 2,
      y: -(c.y + c.h / 2 + (k - (HELPER_CONTACTS - 1) / 2) * HELPER_PITCH),
      z: (z0 + blade) / 2 + 2,
      sx: 2,
      sy: 9,
      sz: blade - z0 - 6,
    })),
  );
  g.add(instanced(new BoxGeometry(1, 1, 1), mat(0xd4_af_5f, { metalness: 0.9, roughness: 0.28 }), blades));
}

const TURN = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 } as const;
/** The TPM's leg, drawn for a 20 reach, cut to these chips' `LEG`. */
const REACH = LEG / 20;

/** Every chip's legs in one draw, each out of its body's edge to its foot, on a PCB top at depth `z`. */
export function helperLegs(g: threeTypes.Group, geo: Geo, z: number): void {
  const legs = geo.chips.flatMap(({ feet }) =>
    feet.map(({ at: [x, y], side }) => ({
      x: x + (side === 'w' ? LEG : 0) - (side === 'e' ? LEG : 0),
      y: -(y + (side === 'n' ? LEG : 0) - (side === 's' ? LEG : 0)),
      z,
      sx: 1.5,
      sy: REACH,
      rz: TURN[side],
    })),
  );
  const o = instanced(gullWing(), mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.3 }), legs);
  o.name = 'helper-legs';
  g.add(o);
}

/** The bond wires a side of the coprocessor's die. */
const WIRES = 12;

/** The coprocessor's open cavity, under its lid: the well, the gold fingers round it, and a wire from each finger to the die's edge. */
export function cavity(g: threeTypes.Group, geo: Geo, z: number): void {
  const lid = lidRect(geo),
    die = geo.chips[0]?.die;
  if (!lid || !die) {
    return;
  }
  const well = { x: lid.x + 8, y: lid.y + 8, w: lid.w - 16, h: lid.h - 16 },
    gold = mat(0xd4_af_5f, { metalness: 0.9, roughness: 0.3 });
  g.add(rectBox(well, z, z + 0.6, mat(0x13_15_18, { roughness: 0.8 })));
  const cx = die.x + die.w / 2,
    cy = -(die.y + die.h / 2),
    gap = (well.w - die.w) / 2,
    at = die.w / 2 + gap * 0.35,
    step = (die.w - 24) / (WIRES - 1);
  const round = [0, 1, 2, 3].flatMap((q) =>
    Array.from({ length: WIRES }, (_, k) => ({ q, t: (k - (WIRES - 1) / 2) * step })),
  );
  // (one ring of pieces, `d` out from the die's middle)
  const ring = (d: number, up: number, s: { sx: number; sy: number; sz: number }): Parameters<typeof instanced>[2] =>
    round.map(({ q, t }) => {
      const a = (q * Math.PI) / 2,
        x = cx + Math.cos(a) * d - Math.sin(a) * t,
        y = cy + Math.sin(a) * d + Math.cos(a) * t;
      return { x, y, z: z + up, rz: a, sx: s.sx, sy: s.sy, sz: s.sz };
    });
  g.add(
    instanced(new BoxGeometry(1, 1, 1), gold, ring(die.w / 2 + gap * 0.74, 0.9, { sx: gap * 0.42, sy: 6, sz: 0.6 })),
    instanced(
      new TorusGeometry(gap * 0.42, 0.9, 4, 5, Math.PI).rotateX(Math.PI / 2),
      gold,
      ring(at, 1.4, { sx: 1, sy: 1, sz: 0.55 }),
    ),
  );
}

/** The passives: a bulk cap and decoupling caps round the chips, clear of the posts and of the copper to the connector. */
export function helperPassives({ kind, r }: Geo): pcbkit3dTypes.Passive[] {
  const at = (row: pcbkit3dTypes.PassiveRow): pcbkit3dTypes.Passive[] =>
    passiveRow({ ...row, x: r.x + row.x, y: r.y + row.y });
  return kind === 'cache'
    ? [
        ...at({ x: 96, y: 66, n: 3, step: 32, pkg: '0603', alongY: true }),
        ...at({ x: 456, y: 56, n: 2, step: 34, pkg: '0603' }),
        ...at({ x: 52, y: 250, n: 7, step: 34, pkg: '0402', turn: true, alongY: true }),
      ]
    : [
        ...at({ x: 120, y: 54, n: 5, step: 44, pkg: '0603' }),
        ...at({ x: 120, y: 496, n: 7, step: 44, pkg: '0603' }),
        ...at({ x: 52, y: 180, n: 6, step: 38, pkg: '0402', turn: true, alongY: true }),
      ];
}

/** The lanes' pitch: the packets of the live view run on the same lines (`ModuleCopper`). */
/** A net's lanes on the top layer, side by side. */
function lanesOf(n: helpergeoTypes.HelperNet): { pts: [number, number][]; w: number }[] {
  return Array.from({ length: n.lanes }, (_, k) => ({
    pts: laneOf({ lanes: n.lanes, pts: n.top }, k),
    w: LANE_PITCH * 0.45,
  }));
}

/** The legs' pads. */
const padsOf = (geo: Geo): Rect[] =>
  geo.chips.flatMap(({ feet }) =>
    feet.map(({ at: [x, y], side }) =>
      side === 'n' || side === 's' ? { x: x - 5, y: y - 8, w: 10, h: 16 } : { x: x - 8, y: y - 5, w: 16, h: 10 },
    ),
  );

function copperOf(geo: Geo): pcbcopper3dTypes.MaskCopper {
  const traces = geo.nets.flatMap(lanesOf);
  return {
    traces,
    // (a lane that goes on inside the board ends in a via)
    vias: geo.nets
      .filter((n) => n.under !== undefined || geo.kind === 'fpu')
      .flatMap((n) => lanesOf(n).flatMap(({ pts }) => pts.slice(-1)))
      .map(([x, y]) => ({ x, y })),
    keep: padsOf(geo),
    npth: geo.holes.map(([x, y]) => ({ x, y, r: 0.65 * MM })),
    via: 4.4,
    drill: 1.9,
    ring: 9,
    hole: 4,
    pour: { clear: 7, edge: 9, round: CORNER_R - 6 },
  };
}

/** The mask over the module's top copper, with the pads, the outlines and the words. */
export function helperMask(g: threeTypes.Group, geo: Geo, { z0, z1 }: { z0: number; z1: number }): void {
  const { kind, r } = geo,
    look = HELPER_LOOK[kind];
  const art: pcbmask3dTypes.MaskArt = {
    ...look.art,
    seed: 0,
    copper: () => copperOf(geo),
    pads: padsOf(geo),
    parts: geo.chips.map(({ body }) => ({ r: body })),
    text: [
      { x: r.x + (kind === 'cache' ? 62 : 84), y: r.y + 24, s: look.name, mm: kind === 'cache' ? 0.72 : 0.95 },
      { x: r.x + r.w - 122, y: r.y + r.h - 14, s: 'SIGIL  REV B', mm: 0.6 },
      ...geo.chips.slice(0, 1).map(({ body }) => ({ x: body.x - 38, y: body.y + 14, s: 'U1', mm: 0.6 })),
    ],
  };
  g.add(
    maskTop(`helper-top:${kind}`, { r, z: z1, px: 60 }, art),
    maskTop(`helper-under:${kind}`, { r, z: z0, under: true, px: 16 }, { ...look.art, seed: 3 }),
  );
}
