/* oxlint-disable import/max-dependencies -- one model: the module's parts, its art and its dies */
// The helper slot's two modules in 3D (HELPER.md "The parts"), the same in the case, in Build my PC and in the gallery: a 22.8 x 24 mm board lying flat over the
// motherboard, its plug pressed into the slot's low connector, its west corners on two nylon posts whose tips come up through it. The cache module carries a tag
// chip and four data chips, thin packages with a leg row on both long sides; the coprocessor one square ceramic chip with legs on its four sides and a gold lid.
// Up close the dies come in over the chips' tops, as the case's view draws them (chips3d.ts: `HelperView`); the coprocessor's lid goes, and its bond wires show.
import { Container, Graphics } from 'pixi.js';
import { BoxGeometry, Group } from 'three';
import type * as threeTypes from 'three';
import { DEVICE_LOD, dieShow } from '@/core/render/lod/lod';
import type { Theme } from '@/core/render/theme';
import { FINISH, fadeTree } from '@/core/render/three/artlod';
import { SEG, drum, instanced, rectBox, softBox } from '@/core/render/three/geometry';
import { NYLON, mat } from '@/core/render/three/materials';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { cacheDies, tagSpec } from '@/features/helper/render/cachemodule';
import { DiePanel } from '@/features/helper/render/diepanel';
import { fpuSpec } from '@/features/helper/render/fpumodule';
import { helperGeo, helperKind, lidRect } from '@/features/helper/render/helpergeo';
import type * as helpergeoTypes from '@/features/helper/render/helpergeo';
import { DATA_DIE } from '@/features/helper/render/helperplans';
import { lay } from '@/features/helper/render/moduleview';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import { helperConn, helperContacts, helperPosts } from '../layout/pins';
import { LV_DIE } from './artset3d';
import type * as artset3dTypes from './artset3d';
import {
  HELPER_LOOK,
  cavity,
  helperLegs,
  helperMask,
  helperOutline,
  helperPassives,
  helperPlug,
} from './helperboard3d';
import { goldLid, passives, pkg } from './pcbkit3d';
import { pcbSlab } from './pcbshape3d';

type Box = Rect;

/** The depths: the board's connector and the plug's shoulder on it, the module's underside and top, the posts' tips. */
export const HELPER_Z = {
  plug: BOARD_Z + 8,
  mate: BOARD_Z + 60,
  pcb: BOARD_Z + 115,
  top: BOARD_Z + 138,
  tip: BOARD_Z + 152,
} as const;

/** The chips stand off the board by this much; how thick a memory chip and the ceramic chip are, and the gold lid. */
const OFF = 2,
  THIN = 22,
  CERAMIC = 32,
  LID = 9;

/** The face the case's view draws the module's dies on: the whole module, just over its chips' tops. */
export interface HelperFace {
  r: Box;
  z: number;
}

/** A module's model: where its live face goes, and the lid that goes as the camera comes in (the coprocessor's). */
export interface HelperModel {
  geo: helpergeoTypes.HelperGeo;
  face: HelperFace;
  lid: Group | null;
  /** What shows only under the lid. */
  under: Group | null;
}

function cacheChips(g: Group, geo: helpergeoTypes.HelperGeo): void {
  const { marks } = HELPER_LOOK.cache;
  for (const [k, c] of geo.chips.entries()) {
    pkg(g, c.body, { z: HELPER_Z.top + OFF, h: THIN, lines: marks[k] ?? [], dot: true, bevel: 4, pin1: 'sw' });
  }
}

function fpuChip(g: Group, geo: helpergeoTypes.HelperGeo): { lid: Group; under: Group } {
  const z = HELPER_Z.top + OFF,
    [chip] = geo.chips,
    lid = new Group(),
    under = new Group(),
    lr = lidRect(geo);
  if (chip && lr) {
    pkg(g, chip.body, { z, h: CERAMIC, lines: [], mould: 0x2a_2d_32, bevel: 5 });
    goldLid(lid, lr, { z: z + CERAMIC, h: LID, lines: HELPER_LOOK.fpu.marks[0] ?? [] });
    cavity(under, geo, z + CERAMIC);
  }
  under.visible = false;
  g.add(lid, under);
  return { lid, under };
}

/** The module `visual` on the slot `r` (layout) into `g`. */
export function helperModel(g: Group, visual: string, r: Box): HelperModel {
  const geo = helperGeo(helperKind(visual), r),
    { plug, mate, pcb, top } = HELPER_Z;
  const slab = pcbSlab(helperOutline(r), { z0: pcb, z1: top }, { mask: HELPER_LOOK[geo.kind].mask });
  slab.name = 'helper-pcb';
  g.add(slab);
  helperPlug(g, r, { z0: plug, z1: pcb, blade: mate });
  helperLegs(g, geo, top);
  passives(g, helperPassives(geo), top);
  helperMask(g, geo, { z0: pcb, z1: top });
  if (geo.kind === 'fpu') {
    return { geo, face: { r, z: top + OFF + CERAMIC + 2 }, ...fpuChip(g, geo) };
  }
  cacheChips(g, geo);
  return { geo, face: { r, z: top + OFF + THIN + 2 }, lid: null, under: null };
}

/** The coprocessor's lid goes and its cavity shows as the camera comes in, over the band every chip's lid uses (`dieShow`). */
export function helperOpen(m: HelperModel, zoom: number): void {
  if (m.lid && m.under) {
    const k = dieShow(zoom, m.geo.chips[0]?.die.w ?? 1);
    m.under.visible = k > 0.01;
    fadeTree(m.lid, 1 - k);
  }
}

/** Each chip's die drawn at rest, in its chip's place: a drawing, not the live view. */
function stillArt(T: Theme, geo: helpergeoTypes.HelperGeo): Container {
  const root = new Container(),
    [first, ...rest] = geo.chips;
  root.addChild(new Graphics());
  if (geo.kind === 'fpu') {
    if (first) {
      root.addChild(lay(new DiePanel(T, fpuSpec).root, first.die, fpuSpec.plan.die.w));
    }
    return root;
  }
  const { tag, data } = cacheDies(T);
  if (first) {
    root.addChild(lay(tag.root, first.die, tagSpec.plan.die.w));
  }
  for (const [k, c] of rest.entries()) {
    const die = data[k];
    if (die) {
      root.addChild(lay(die.root, c.die, DATA_DIE.w));
    }
  }
  return root;
}

/** The dies' stills baked over their chips (`stillArt`): the gallery's and Build my PC's, where no live view runs. They fade with `helperStillFade`. */
export function helperStills(
  { art, T }: { art: artset3dTypes.ArtSet; T: Theme },
  g: threeTypes.Object3D,
  m: HelperModel,
): Group {
  const b = art.baker(() => stillArt(T, m.geo)),
    root = new Group();
  for (const c of m.geo.chips) {
    art.surface(root, b.bake, c.die, m.face.z, LV_DIE, FINISH.die);
  }
  g.add(root);
  return root;
}

export const helperStillFade = (stills: Group, m: HelperModel, zoom: number): void => {
  fadeTree(stills, dieShow(zoom, m.geo.chips[0]?.die.w ?? 1));
};

/** The zoom a double click flies to: the dies all in. */
export const HELPER_RAIL = { z: HELPER_Z.top, zoom: DEVICE_LOD.helper.lid } as const;

/** The slot on the board: the low connector the module's plug presses into, its legs, and the two nylon posts with their snap tips. */
export function helperSocket(r: Box): Group {
  const g = new Group(),
    c = helperConn(r),
    z0 = BOARD_Z,
    { mate } = HELPER_Z,
    side = 20,
    end = 11,
    black = mat(0x1d_1e_22, { roughness: 0.5 }),
    nylon = mat(NYLON, { roughness: 0.6 });
  g.name = 'helper-socket';
  g.add(
    softBox({ x: c.x, y: c.y, w: side, h: c.h }, z0, mate, black, 4),
    softBox({ x: c.x + c.w - side, y: c.y, w: side, h: c.h }, z0, mate, black, 4),
    rectBox({ x: c.x + side - 1, y: c.y, w: c.w - 2 * side + 2, h: end }, z0, mate - 1, black),
    rectBox({ x: c.x + side - 1, y: c.y + c.h - end, w: c.w - 2 * side + 2, h: end }, z0, mate - 1, black),
    rectBox({ x: c.x + side - 1, y: c.y + end, w: c.w - 2 * side + 2, h: c.h - 2 * end }, z0, z0 + 6, black),
  );
  const feet = (['w', 'e'] as const).flatMap((s) => helperContacts(r, s).map(([x, y]) => ({ x, y: -y })));
  const box = new BoxGeometry(1, 1, 1),
    springs = feet.map(({ y }, k) => {
      const x = c.x + (k < feet.length / 2 ? side : c.w - side);
      return { x, y, z: z0 + 34, sx: 2, sy: 9, sz: 44 };
    });
  g.add(
    instanced(
      box,
      mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.3 }),
      feet.map(({ x, y }) => ({ x, y, z: z0 + 2.5, sx: 20, sy: 9, sz: 4 })),
    ),
    instanced(box, mat(0xd4_af_5f, { metalness: 0.9, roughness: 0.28 }), springs),
  );
  for (const [x, y] of helperPosts(r)) {
    g.add(
      drum({ x, y, z0, z1: HELPER_Z.pcb, r: 26, sides: SEG.lowDisc }, nylon),
      drum({ x, y, z0: HELPER_Z.pcb, z1: HELPER_Z.tip, r: 13, sides: SEG.post }, nylon),
    );
  }
  return g;
}
