// The monitor's body in 3D, its plan and its cable seats. `Monitor` (props3d.ts)
// adds the picture, its glass and the lights. It is at the machine's scale (23 units a mm, as every PC part, so it reads true beside the case;
// the room's furniture keeps its 18.7): a 27 in. monitor (a 598 x 336 mm picture, the panel 612 x 356 mm). A 7.8 mm panel in a satin metal band
// whose edges are cut 1.7 mm (the cut catches the light all round the front); one sheet of black glass over the picture and its 7 mm border,
// edge to edge on three sides (`glassRect`), and a 12 mm dark satin chin with the maker's name; the back thin at its top, with the electronics
// in a rounded housing under it (its vents, rating label and lock slot, the boss the VESA 100 bracket screws to, a line of light round the
// boss: `propMonitorParts.ts` `backRing`); the video socket and the power cord's strain relief at the bottom edge, where the cables leave
// (`monitorSeats`); five buttons under the chin's east end; a brushed aluminium stand (`monitorstand.ts`): a height-adjustable column with a
// cable hole through it, on a thin, wide plate with cut edges.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { drawLockup } from '@/core/render/brands';
import { pvcMat } from '@/core/render/three/cordmats';
import { paint, place, rectBox, SEG } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { POWER_DX, VIDEO_DX } from '@/features/board/render/layout/layout';
import { bracket, housing } from './monitorback';
import type * as backTypes from './monitorback';
import { along, FOOT_T, MM, PAD, slab, strainRelief } from './monitorparts';
import type * as partTypes from './monitorparts';
import { base, brushed, stem } from './monitorstand';

type V3 = [number, number, number];

/** A box of the monitor for the cables to go round: a layout rect and a depth range. */
export interface MonitorBox {
  r: geometryTypes.RectLike;
  z0: number;
  z1: number;
}

/** Where the monitor's parts go (layout x and y, depth z; from the panel `m`, the desk top `deskY` and the panel's back `z0`). */
export interface MonitorPlan {
  panel: MonitorBox;
  /** The housing's hump, and the boss with the bracket and its screws on it. */
  hump: MonitorBox;
  boss: MonitorBox;
  /** The VESA bracket's middle (layout). */
  vesa: { x: number; y: number };
  /** The stand: the column with the hinge block on its front, and the foot with its pads. */
  column: MonitorBox;
  foot: MonitorBox;
}

export function monitorPlan(m: geometryTypes.RectLike, deskY: number, z0: number): MonitorPlan {
  const cx = m.x + m.w / 2,
    vesa = { x: cx, y: m.y + m.h * 0.5 };
  const hump: MonitorBox = {
    r: { x: m.x + m.w * 0.14, y: m.y + m.h * 0.2, w: m.w * 0.72, h: m.h * 0.72 },
    z0: z0 - 25.7 * MM,
    z1: z0,
  };
  const boss: MonitorBox = {
    r: { x: vesa.x - 77.5 * MM, y: vesa.y - 77.5 * MM, w: 155 * MM, h: 155 * MM },
    z0: z0 - 37 * MM,
    z1: hump.z0,
  };
  // the stand carries the panel: its widths follow the panel's (70 and 250 mm under a 548 mm one, 78 and 279 mm under the 27 inch one)
  const k = m.w / 548.1,
    neck = 70 * k,
    wide = 250 * k;
  // the column: 30 mm deep, behind the bracket and its hinge block, from over the bracket down into the foot
  const top = vesa.y - 75 * MM,
    column: MonitorBox = {
      r: { x: cx - neck / 2, y: top, w: neck, h: deskY - PAD - FOOT_T + 3.2 * MM - top },
      z0: z0 - 70.6 * MM,
      z1: z0 - 35 * MM,
    };
  // the foot: the column at its back, its front 74 mm out in front of the panel (the felt mat starts there: a bigger foot reaches further back)
  const foot: MonitorBox = {
    r: { x: cx - wide / 2, y: deskY - PAD - FOOT_T, w: wide, h: FOOT_T + PAD },
    z0: z0 - 90.9 * k,
    z1: z0 + 74.1 * MM,
  };
  return { panel: { r: m, z0, z1: z0 + 180 }, hump, boss, vesa, column, foot };
}

/**
 * The video socket and the power cord's exit, under the panel's east half (layout `VIDEO_SOCKET` and `MONITOR_POWER`): 8.6 mm up inside the
 * housing, 1 mm behind the panel, the cable leaving down and back toward the wall. Both monitors have them at the same place.
 */
export function monitorSeats(
  m: geometryTypes.RectLike,
  z0: number,
): { video: partTypes.MonitorSeat; power: partTypes.MonitorSeat } {
  const cx = m.x + m.w / 2,
    y = -(m.y + m.h - 8.6 * MM),
    axis: V3 = [0, -0.6, -0.8];
  return {
    video: { at: [cx + VIDEO_DX, y, z0 - 1.1 * MM], axis },
    power: { at: [cx + POWER_DX, y, z0 - 1.1 * MM], axis },
  };
}

/** The video cable's plug at the monitor: a real HDMI plug's moulded boot, 18.6 x 8.6 mm, 30 mm of it out of the socket (plugs3d.ts `hdmiPlug`). */
export const MONITOR_PLUG = { w: 18.6 * MM, h: 8.6 * MM, l: 30 * MM };

/** The materials of a monitor's body. */
const monitorMats = (): backTypes.MonitorMats => ({
  shell: mat(0x2a_2d_32, { roughness: 0.45, metalness: 0.2 }),
  back: mat(0x2a_2d_32, { roughness: 0.6 }),
  dark: mat(0x13_15_18, { roughness: 0.75 }),
  rubber: mat(0x05_06_08, { roughness: 0.92 }),
  steel: mat(0x95_9a_a3, { metalness: 0.8, roughness: 0.35 }),
  // (matt enough that the sky light's one spot leaves no glint on the top edge for the bloom)
  trim: mat(0x95_9a_a3, { metalness: 0.6, roughness: 0.62 }),
  alu: mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.4, map: brushed() }),
});

/** The body: everything but the picture, its glass and the lights. `screen` is the picture's rect. */
export function monitorBody(
  m: geometryTypes.RectLike,
  screen: geometryTypes.RectLike,
  { deskY, z0 }: { deskY: number; z0: number },
): Group {
  const R = new Group(),
    p = monitorPlan(m, deskY, z0),
    mats = monitorMats();
  front(R, { panel: p.panel, screen }, mats);
  housing(R, p, mats);
  bracket(R, p, mats);
  stem(R, { p, deskY }, mats);
  base(R, { p, deskY }, mats);
  ports(R, monitorSeats(m, z0), mats);
  return R;
}

/** The panel is 7.8 mm thick; its band's edges are cut 1.7 mm, front and back; the glass and the chin start a hair inside the cut. */
const PANEL_T = 180,
  CUT = 1.7 * MM,
  LAND = 6;

/** The glass sheet on the panel's front: inside the band's cut on three sides, from the top down to the chin (1.3 mm under the picture `screen`). */
export function glassRect(m: geometryTypes.RectLike, screen: geometryTypes.RectLike): geometryTypes.RectLike {
  const g = CUT + LAND;
  return { x: m.x + g, y: m.y + g, w: m.w - 2 * g, h: screen.y + screen.h + 30 - (m.y + g) };
}

/** The panel from the front: the band, the glass's black sheet, the chin with the maker's name, and the buttons. */
function front(
  R: Group,
  { panel, screen }: { panel: MonitorBox; screen: geometryTypes.RectLike },
  { shell, trim, dark }: backTypes.MonitorMats,
): void {
  const { r: m, z0 } = panel,
    cx = m.x + m.w / 2,
    by = m.y + m.h,
    zf = z0 + PANEL_T;
  // the band: the panel's body, its front and back edges cut flat (a cut shades as one face, so it shows as one clean line of light)
  const cut = { t: CUT, s: CUT, rad: 3.5 * MM, seg: SEG.bevelFlat },
    band = new Mesh(slab({ w: m.w, h: m.h, d: PANEL_T - 2 * CUT }, cut), trim);
  band.position.set(cx, -(m.y + m.h / 2), z0 + CUT);
  R.add(place(band));
  // the glass: black behind the picture and round it (it has no light of its own: the pane over it, `glassPane`, mirrors the room)
  const glass = glassRect(m, screen),
    chinTop = glass.y + glass.h,
    chinBot = by - CUT - LAND;
  // (the family's black, unlit: one base colour less than a pure black of its own)
  R.add(rectBox(glass, zf - 4, zf + 1, new MeshBasicMaterial({ color: 0x05_06_08 })));
  // (the chin is flush with the glass: a step between them showed as a dotted line of light at a slant look)
  R.add(rectBox({ x: glass.x, y: chinTop, w: glass.w, h: chinBot - chinTop }, zf - 4, zf + 1, shell));
  // the maker's lockup on the chin (`brands/hikari.ts`), in one silver
  const name = paint({ w: 512, h: 64 }, (c, w, h) => {
    drawLockup(c, 'hikari', { x: w / 2, y: h / 2, h: h * 0.72, ink: '#c4c9cf', acc: null, align: 'center' });
  });
  const logo = new Mesh(
    new PlaneGeometry(1240, 155),
    mat(0xff_ff_ff, { map: name, transparent: true, roughness: 0.35, metalness: 0.5 }),
  );
  logo.position.set(cx, -(chinTop + chinBot) / 2, zf + 3);
  R.add(logo);
  // five buttons under the chin's east end (the power button the last, by the light)
  for (let k = 0; k < 5; k++) {
    R.add(
      rectBox({ x: m.x + m.w - 2050 + k * 330, y: by - 4, w: k === 4 ? 230 : 190, h: 30 }, z0 + 56, z0 + 124, dark),
    );
  }
}

/** The ports at the bottom edge: the video socket's dark surround the plug leaves through, the power cord's ribbed boot, moulded on the cord in its own black. */
function ports(
  R: Group,
  seat: { video: partTypes.MonitorSeat; power: partTypes.MonitorSeat },
  { dark }: Pick<backTypes.MonitorMats, 'dark'>,
): void {
  const surround = new BoxGeometry(MONITOR_PLUG.w + 6.4 * MM, MONITOR_PLUG.h + 4.8 * MM, 6.7 * MM);
  R.add(along(new Mesh(surround, dark), seat.video, 1.2 * MM));
  const boot = new Mesh(strainRelief(), pvcMat(0x13_15_18));
  R.add(along(boot, seat.power, 0));
}
