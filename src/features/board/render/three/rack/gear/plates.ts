// The plain 1 unit plates of the rack (docs/render/rack.md "The gear"): the blanking panel that snaps in without a tool, and the bar with rings that carries the
// patch leads. The game had no open ring that a lead lies in: the bar's rings are modelled here.
import { Group, Mesh, TorusGeometry } from 'three';
import {
  EARS,
  HOLE,
  SEG,
  UNIT,
  badgeTex,
  block,
  boxes,
  decal,
  decalMat,
  face,
  mm,
  perforated,
  place,
  rod,
  settled,
  thumbscrews,
} from './parts';
import type * as partsTypes from './parts';

const H = UNIT - 0.8,
  HALF = EARS.w / 2;

/** A blanking panel: a thin plastic face with a raised field, a sprung tongue at each end that a finger presses. */
export function blankPanel(L: partsTypes.Looks): Group {
  const g = new Group();
  g.name = 'blanking panel';
  g.add(
    block({ x: [-HALF, HALF], y: [0, H], z: [0, 2.4] }, L.front, 1),
    block({ x: [-196, 196], y: [7, H - 7], z: [2.4, 3.6] }, L.front, 1),
  );
  const pegs = [-1, 1].flatMap((s) =>
    [6.35, 38.1].map((y) => ({ x: mm(s * HOLE.x), y: mm(y - 0.4), z: mm(-5), sx: mm(8), sy: mm(8), sz: mm(10) })),
  );
  g.add(boxes(L.plastic, pegs));
  for (const s of [-1, 1]) {
    const x = s * 221;
    g.add(
      block({ x: [x - 12, x + 12], y: [H / 2 - 9, H / 2 + 9], z: [2.4, 3] }, L.plastic, 0.6),
      block({ x: [x - 9, x + 9], y: [H / 2 - 5.5, H / 2 + 5.5], z: [2.6, 5] }, L.touch, 1),
    );
  }
  const badge = badgeTex('rack-blank', 256, 64, 'hako', '#5a5f68', null, '#131518', { h: 0.62 });
  g.add(decal(face([150, 186], [H / 2 - 4.5, H / 2 + 4.5]), mm(3.6) + 1, decalMat(badge, { metal: 0.3, rough: 0.55 })));
  return settled(g);
}

/** The bar's rings: their middles across, how far they reach out of the plate, their inner height (mm). A lead that lies in them runs at `RING.z`. */
export const RINGS = [-196, -98, 0, 98, 196] as const;
export const RING = { deep: 58, tall: 36, r: 2.2, z: 26 } as const;

/** Half the gap in a ring's front (rad). */
const GAP = 0.16;

/** The rings: each a rod out of the plate, round to the front, and back; open at its middle, where a lead goes in. */
function rings(g: Group, L: partsTypes.Looks): void {
  const y = H / 2,
    { deep, tall, r } = RING,
    bend = tall / 2 - r,
    arc = new TorusGeometry(mm(bend), mm(r), SEG.frameBar, SEG.midRound, Math.PI / 2 - GAP);
  for (const x of RINGS) {
    for (const s of [-1, 1]) {
      const o = place(new Mesh(arc, L.satin));
      // (its plane is the ring's: from the upper rod to the front, or from the front to the lower rod)
      o.rotation.set(0, -Math.PI / 2, s > 0 ? GAP : -Math.PI / 2);
      o.position.set(mm(x), mm(y), mm(deep - bend));
      g.add(
        o,
        rod({ a: [mm(x), mm(y + s * bend), 0], b: [mm(x), mm(y + s * bend), mm(deep - bend)], r: mm(r) }, L.satin),
      );
    }
  }
}
/** The cable bar: a plate with five open rings, a slot in the middle of each for a lead to go in by. */
export function ringBar(L: partsTypes.Looks): Group {
  const g = new Group(),
    y = H / 2,
    spots = [-1, 1].map((s) => ({ x: mm(s * HOLE.x), y: mm(y), z: mm(EARS.t) }));
  g.name = 'cable bar';
  g.add(block({ x: [-HALF, HALF], y: [0, H], z: [0, EARS.t] }, L.front, 0.8));
  g.add(thumbscrews(spots, 'z+', mm(4.4), mm(9), L.bright));
  for (const x of [-147, -49, 49, 147]) {
    // (long holes between the rings: a lead can go through to the rear)
    const hole = face([x - 26, x + 26], [y - 5, y + 5]);
    perforated(g, hole, { z: mm(EARS.t) + 1, kind: 'slot', pitch: mm(10), tone: 0x2a_2d_32, metal: 0.35 });
  }
  rings(g, L);
  return settled(g);
}
