// What the battery supply's lid covers beside its trays (docs/render/rack.md "The gear"): one power board. From the rear to the front: the mains filter and the
// transfer relays, the big transformer, the inverter's transistors on their plates, the charger, the small processor. Two fans blow out of the rear.
import { Group } from 'three';
import {
  at,
  block,
  crystal,
  fanPart,
  mat,
  maskTop,
  mm,
  passiveRow,
  passives,
  pcbSlab,
  pkg,
  qfnLeads,
  softBox,
} from './parts';
import type * as partsTypes from './parts';
import { BAY } from './batterytray';
import { can, choke, copperMat, sinkPlate, transformer } from './powerparts';

/** The board: its west and rear edge, its size, its top over the supply's floor (mm). */
const DECK = { x: 17, z: -350, w: 193, d: 326, top: 8 } as const;
/** The rear fans' middles across (mm). */
const FANS_X = [52, 94] as const;

/** The stages of the board, each with the middle where the light passes it (mm on the board: x from its west, y from its rear edge). */
export const POWER_AT = {
  filter: { x: 140, y: 30 },
  relay: { x: 88, y: 52 },
  transformer: { x: 118, y: 128 },
  inverter: { x: 118, y: 214 },
  charger: { x: 30, y: 128 },
  brain: { x: 120, y: 290 },
} as const;
/** A point of the board in the supply's frame (mm). */
export const onPowerDeck = ({ x, y }: { x: number; y: number }, up = 0): { x: number; y: number; z: number } => ({
  x: DECK.x + x,
  y: DECK.top + up,
  z: DECK.z + y,
});

/** The mains side: the filter's choke and capacitors, the two relays that change over from the wall to the inverter. */
function mainsSide(S: Group): void {
  const { filter, relay } = POWER_AT,
    film = mat(0xd4_af_5f, { roughness: 0.5 }),
    blue = mat(0x2f_63_c8, { roughness: 0.45 });
  choke(S, { x: filter.x, y: filter.y }, 13);
  S.add(
    softBox(at(filter.x + 32, filter.y, { w: 26, d: 12 }), 0, mm(20), film, mm(1)),
    softBox(at(filter.x - 27, filter.y - 4, { w: 12, d: 24 }), 0, mm(19), film, mm(1)),
  );
  for (const [k, dx] of [-44, -20].entries()) {
    const r = at(relay.x + dx, relay.y, { w: 20, d: 28 });
    S.add(softBox(r, mm(0.4), mm(24), blue, mm(0.8)));
    pkg(S, at(relay.x + dx, relay.y, { w: 17, d: 25 }), { z: mm(24), h: mm(0.3), lines: [`K${k + 1}`, '30A 48V'] });
  }
}

/** The power side: the transformer, the inverter's two plates with four transistors each, the bus capacitors, the copper bars to the trays. */
function powerSide(S: Group): void {
  const { transformer: t, inverter: v, charger: c } = POWER_AT;
  transformer(S, t, { w: 82, d: 74, h: 66 });
  for (const s of [-1, 1]) {
    sinkPlate(S, { x: v.x, y: v.y + s * 21 }, { w: 96, h: 46, n: 4 });
  }
  for (let k = 0; k < 6; k++) {
    can(S, { x: 78 + k * 16, y: v.y + 1 }, { r: 7, h: 32 });
  }
  // (the charger: a supply of its own, small)
  transformer(S, c, { w: 30, d: 26, h: 26 });
  sinkPlate(S, { x: c.x, y: c.y + 28 }, { w: 34, h: 28, n: 1 });
  can(S, { x: c.x - 14, y: c.y - 26 }, { r: 7, h: 24 });
  choke(S, { x: c.x + 12, y: c.y - 26 }, 8);
  const copper = copperMat();
  for (const y of [222, 238]) {
    S.add(softBox(at(33, y, { w: 58, d: 9 }), mm(5), mm(7), copper, mm(0.3)));
    S.add(softBox(at(8, y, { w: 8, d: 9 }), 0, mm(5), copper, mm(0.3)));
    S.add(softBox(at(58, y, { w: 8, d: 9 }), 0, mm(5), copper, mm(0.3)));
  }
}

/** The small side by the front: the processor that watches the wall, its driver chips, its crystal, the lead to the display. */
function brain(S: Group, L: partsTypes.Looks): void {
  const { x, y } = POWER_AT.brain,
    tin = mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.32 }),
    r = at(x, y, { w: 14, d: 14 });
  pkg(S, r, { z: 0, h: mm(1.4), lines: ['RD-U1', '32-BIT'] });
  qfnLeads(S, r, { pitch: mm(0.6), tin });
  crystal(S, at(x + 15, y, { w: 3.2, d: 5 }), { z: 0, h: mm(1), value: '16.000' });
  for (let k = 0; k < 4; k++) {
    pkg(S, at(70 + k * 26, 258, { w: 10, d: 7 }), { z: 0, h: mm(1.8), lines: ['GD2'] });
  }
  passives(
    S,
    [
      ...passiveRow({ x: mm(64), y: mm(270), n: 34, step: mm(3.2), pkg: '0603', turn: true }),
      ...passiveRow({ x: mm(96), y: mm(304), n: 20, step: mm(2.6), pkg: '0402', turn: true }),
    ],
    0,
  );
  S.add(softBox(at(162, 306, { w: 24, d: 6 }), 0, mm(9), L.header, mm(0.5)));
}

/** The inside in the supply's frame and the rotors that turn. */
export function batteryInside(L: partsTypes.Looks, rear: number): { root: Group; rotors: Group[] } {
  const g = new Group(),
    S = new Group(),
    r = { x: 0, y: 0, w: mm(DECK.w), h: mm(DECK.d) },
    corners = [
      [0, 0],
      [r.w, 0],
      [r.w, r.h],
      [0, r.h],
    ] as const;
  g.name = 'battery supply inside';
  S.rotation.x = -Math.PI / 2;
  S.position.set(mm(DECK.x), mm(DECK.top), mm(DECK.z));
  S.add(
    pcbSlab(corners, { z0: -mm(1.6), z1: 0 }, { mask: 0x17_3d_29 }),
    maskTop('rack-battery', { r, z: 0, px: 6 }, { mask: '#173d29', trace: '#1f5a3a', seed: 5, parts: [] }),
  );
  mainsSide(S);
  powerSide(S);
  brain(S, L);
  g.add(S);
  const rotors = FANS_X.map((x) => {
    const { root, spin } = fanPart({ size: 40, tier: 0 }, mm(40), { depth: mm(20), level: 1 }),
      turning = new Group();
    root.position.set(mm(x), mm(60), mm(rear + 13));
    turning.position.copy(root.position);
    turning.userData['spin'] = true;
    turning.add(spin.rotor);
    g.add(root, turning);
    return turning;
  });
  // the trays' connectors at the back of their bay
  for (const x of [-157, -46]) {
    g.add(block({ x: [x - 21, x + 21], y: [22, 50], z: [BAY.z[0] - 14, BAY.z[0] - 1.5] }, L.plastic, 1.5));
  }
  return { root: g, rotors };
}
