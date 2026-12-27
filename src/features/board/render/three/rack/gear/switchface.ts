// The switch's front (docs/render/rack.md "The gear"): 24 RJ45 jacks in two rows, the lower one's latches down and the upper one's up, four SFP+ cages, the status
// lights, the console port. `portAt` is where a plug goes in: the cables and the light in the chip read it.
import { Group } from 'three';
import { RACK_SWITCH } from '@/features/network/sim/rackswitch';
import type { LampSpot } from './lamps';
import { SFP, cages, copperModule, dustPlug } from './sfp';
import {
  EARS,
  FONT,
  badgeTex,
  block,
  decal,
  decalMat,
  face,
  jackIn,
  jackLook,
  jackRow,
  mm,
  perforated,
  tex,
} from './parts';
import type * as partsTypes from './parts';

/** The copper ports, and all of them. */
export const COPPER_PORTS = RACK_SWITCH.copper.ports,
  PORTS = COPPER_PORTS + RACK_SWITCH.cages.ports;
const COLS = COPPER_PORTS / 2,
  PITCH = 14.1,
  /** The first jack column's middle, and the gap between the two blocks of six columns. */
  X0 = -118,
  GAP = 7,
  /** The two rows' middles over the switch's foot: the lower, the upper. */
  ROWS = [12.8, 28] as const,
  CAGE_X = [92, 108.5] as const;
const STATUS = ['PWR', 'SYS', 'FAN', 'TEMP'],
  STATUS_X = -160;
/** The face the jacks open in, over the ears' back (mm). */
export const FACE_Z = EARS.t + 1.2;
/** The columns' middles (mm). */
export const columnX = (c: number): number => X0 + c * PITCH + (c >= COLS / 2 ? GAP : 0);

/** The port `p` in the switch's frame: the copper ports first (0 the upper left, 1 under it), then the cages. `up`: its latch is on top. */
export function portAt(p: number): { x: number; y: number; z: number; up: boolean } {
  const { ports } = RACK_SWITCH.copper,
    cage = p >= ports,
    k = cage ? p - ports : p,
    c = Math.floor(k / 2),
    up = k % 2 === 0;
  return { x: cage ? CAGE_X[c === 0 ? 0 : 1] : columnX(c), y: ROWS[up ? 1 : 0], z: cage ? EARS.t + 0.8 : FACE_Z, up };
}

/** The jacks: the lower row as the router's, the upper row turned half round, so both rows' lights stand between them. */
function jacks(g: Group, L: partsTypes.Looks): void {
  const look = jackLook(L.bright);
  for (const up of [false, true]) {
    const row = jackRow(),
      turned = new Group();
    for (let c = 0; c < COLS; c++) {
      const s = up ? -1 : 1;
      jackIn(row, { x: mm(s * columnX(c)), y: mm(s * ROWS[up ? 1 : 0]), face: mm(FACE_Z) }, { look, fine: false });
    }
    turned.rotation.z = up ? Math.PI : 0;
    turned.add(row);
    g.add(turned);
  }
}

/** Every light: for each copper port its link and its traffic light in the jack's own two windows, one for each cage, then the four of the switch itself. */
export function switchLamps(): LampSpot[] {
  const out: LampSpot[] = [];
  for (let p = 0; p < COPPER_PORTS; p++) {
    const { x, y, up } = portAt(p),
      s = up ? -1 : 1;
    for (const side of [-1, 1]) {
      out.push({ x: x + side * 3.45, y: y + s * 4.7, z: FACE_Z + 0.15, w: 2.1, h: 0.85 });
    }
  }
  for (let k = 0; k < RACK_SWITCH.cages.ports; k++) {
    const { x, up } = portAt(COPPER_PORTS + k);
    out.push({ x: x + (up ? -3 : 3), y: (ROWS[0] + ROWS[1]) / 2, z: EARS.t + 0.2, w: 2.6, h: 1.6 });
  }
  for (let k = 0; k < STATUS.length; k++) {
    out.push({ x: STATUS_X, y: 33 - k * 6.4, z: EARS.t + 0.2, w: 3, h: 1.8 });
  }
  return out;
}
/** The first status light among the lamps. */
export const STATUS_AT = COPPER_PORTS * 2 + RACK_SWITCH.cages.ports;

/** The print: the ports' numbers over the jacks and under them, the cages', the words at the status lights. */
function print(g: Group): void {
  const [x0, x1] = [-172, 120],
    px = 6,
    W = (x1 - x0) * px,
    H = 42 * px,
    map = tex('rack-switch', W, H, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#d6d1c2';
      c.textBaseline = 'middle';
      const say = (s: string, x: number, y: number): void => {
        c.fillText(s, (x - x0) * px, h - y * px);
      };
      c.textAlign = 'center';
      c.font = `600 ${2.9 * px}px ${FONT}`;
      for (let p = 0; p < PORTS; p++) {
        const { x, up } = portAt(p);
        say(String(p + 1), x, up ? 36.2 : 4.6);
      }
      say('10G', 100, 40);
      c.textAlign = 'left';
      c.font = `600 ${2.7 * px}px ${FONT}`;
      for (const [k, s] of STATUS.entries()) {
        say(s, STATUS_X + 3, 33 - k * 6.4);
      }
    });
  g.add(decal(face([x0, x1], [0, 42]), mm(EARS.t) + 1, decalMat(map, { cut: true, rough: 0.6 })));
}

/** What is in the cages, by port: a dust plug (`empty`), a copper module. An optical module comes with its lead (`plugs.ts`). */
export interface Cages {
  empty?: readonly number[];
  copper?: readonly number[];
}

/** The front's parts on the ears' plate: the jacks, the cages with what is in them, the badge, the console port, the vents at the right. */
export function switchFront(L: partsTypes.Looks, { empty = [], copper = [] }: Cages): Group {
  const g = new Group(),
    z = mm(EARS.t) + 1,
    row = jackRow();
  jacks(g, L);
  const spots = [0, 1, 2, 3].map((k) => portAt(COPPER_PORTS + k));
  cages(g, spots, { z: EARS.t, L });
  for (const [p, plug] of [
    ...empty.map((k) => [k, dustPlug()] as const),
    ...copper.map((k) => [k, copperModule()] as const),
  ]) {
    const { x, y, z: cage } = portAt(p);
    plug.position.set(mm(x), mm(y), mm(cage));
    g.add(plug);
  }
  print(g);
  const badge = badgeTex('switch', 512, 128, 'relay', '#d6d9de', null, '#131518', { h: 0.7 });
  g.add(decal(face([-212, -172], [27, 37]), z, decalMat(badge, { metal: 0.3, rough: 0.5 })));
  jackIn(row, { x: mm(-198), y: mm(13), face: mm(FACE_Z) }, { look: jackLook(L.bright), fine: false });
  g.add(row, block({ x: [-179.4, -177.6], y: [11.2, 13], z: [EARS.t, EARS.t + 0.1] }, L.dark));
  perforated(g, face([130, 211], [6, 37.6]), { z, kind: 'hex', pitch: mm(4.2), tone: 0x2a_2d_32, metal: 0.35 });
  // (a pinstripe between the copper and the fast ports)
  g.add(block({ x: [80.5, 81.1], y: [6, 37.6], z: [EARS.t, EARS.t + 0.15] }, L.satin));
  return g;
}
/** The depth of a cage behind the front (mm). */
export const CAGE_DEEP = SFP.deep;
