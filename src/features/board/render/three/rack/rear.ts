// A server's rear (docs/render/rack.md): its wall, open for the two supplies and for the riser's cards, the board's jacks, the vents. What stands in the openings is
// `supply.ts` and `cardspot.ts`.
import { Group } from 'three';
import { SLOT_BAY } from '../cardspec3d';
import { perforated, shapeOf, slab } from '../casekit3d';
import { jackLook } from '../rj45jack3d';
import { jackIn, jackRow } from '../routerjacks3d';
import { block, corners, face } from './kit';
import type * as kitTypes from './kit';
import { SERVER, SUPPLY, mm } from './plan';
import type * as planTypes from './plan';
import { SUPPLY_Y, serverPorts } from './ports';
import { riserSlots } from './serverplan';
import type * as serverplanTypes from './serverplan';

type Ends = readonly [number, number];
/** The room of a card's outputs from the riser's face to the end of its bracket (mm). */
const OPENING: Ends = [6.5, 107];

/** The opening behind a slot in the wall, in the server's x and y. */
function openingOf({ x, dir, y }: serverplanTypes.RiserSlot): [Ends, Ends] {
  const [a, b] = [x + dir * OPENING[0], x + dir * OPENING[1]],
    north = SLOT_BAY.north / mm(1) - 2.2,
    south = SLOT_BAY.south / mm(1) - 2.2;
  return [[Math.min(a, b), Math.max(a, b)], dir < 0 ? [y - south, y + north] : [y - north, y + south]];
}

/** The ports over the board's rear edge. */
function ports(g: Group, L: kitTypes.Looks, chassis: Pick<planTypes.Chassis, 'd'>): void {
  const { lan, management } = serverPorts(chassis),
    row = jackRow(),
    look = jackLook(L.bright);
  // (the rear's own frame: its x is the server's, mirrored)
  for (const [x, y] of [...lan, management]) {
    jackIn(row, { x: mm(-x), y: mm(y), face: mm(1.2) }, { look, fine: false });
  }
  g.add(row);
  for (const y of [9, 17]) {
    g.add(
      block({ x: [138, 152], y: [y, y + 6.4], z: [0, 1] }, L.bright),
      block({ x: [138.7, 151.3], y: [y + 0.7, y + 5.7], z: [1, 1.1] }, L.dark),
      block({ x: [139.4, 150.6], y: [y + 1.1, y + 3], z: [1.1, 1.4] }, L.touch),
    );
  }
  g.add(
    block({ x: [174, 205], y: [27, 39], z: [0, 1] }, L.bright, 0.8),
    block({ x: [180, 199], y: [28.6, 37.4], z: [1, 5.5] }, L.bright, 1.5),
    block({ x: [181.4, 197.6], y: [29.8, 36.2], z: [5.5, 5.6] }, L.dark),
  );
}

/** Where the wall is vented (the rear's own x): over the jacks, and between the cards and the supplies. */
const ventsOf = (d: number): readonly [Ends, Ends][] =>
  d < 500
    ? [
        [
          [142, 208],
          [46, 80],
        ],
        [
          [-128, 14],
          [10, 80],
        ],
      ]
    : [
        [
          [118, 208],
          [46, 80],
        ],
        [
          [-128, -14],
          [8, 30],
        ],
        [
          [-128, -14],
          [68, 82],
        ],
      ];

/** The rear in the server's frame. */
export function serverRear(L: kitTypes.Looks, { d }: Pick<planTypes.Chassis, 'd'>): Group {
  const g = new Group(),
    half = SERVER.w / 2,
    { h, sheet } = SERVER;
  g.name = 'server rear';
  // (built as seen from behind, then turned to face away: its x is the server's, mirrored)
  g.rotation.y = Math.PI;
  g.position.z = -mm(d);
  const bays = SUPPLY_Y.map((y) =>
      corners([-SUPPLY.x - SUPPLY.w - 0.4, -SUPPLY.x + 0.4], [y - 0.2, y + SUPPLY.h + 0.2]),
    ),
    cards = riserSlots({ d }).map((s) => {
      const [[x0, x1], y] = openingOf(s);
      return corners([-x1, -x0], y);
    }),
    wall = shapeOf(corners([-half, half], [0, h]), [...bays, ...cards]);
  g.add(slab(wall, -mm(sheet), 0, L.steel, mm(0.2)));
  ports(g, L, { d });
  for (const [x, y] of ventsOf(d)) {
    perforated(g, face(x, y), { z: 1, kind: 'hex', pitch: mm(5), tone: 0x95_9a_a3, metal: 0.6 });
  }
  return g;
}
