/* oxlint-disable import/max-dependencies -- the PC's cards, their slots and their motion on a board of the server */
// A server's riser (docs/render/rack.md "Inside a server"): a board that stands on the mainboard and turns the card slots on their side, so that the PC's own cards
// lie flat in a server. It comes out with its cards on it; then a card comes out of it by the PC's own motion (`buildmotion.ts`). New: the riser and its frame.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
import { pcieSlot } from '../boardmodel3d';
import type * as closeupTypes from '../showcase/closeup';
import { cardSteps } from './cardonriser';
import type * as cardonriserTypes from './cardonriser';
import { onFirstSlot, railRect, slotSpace } from './cardspot';
import type * as cardspotTypes from './cardspot';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { RISER, moveAt } from './moves';
import type * as movingTypes from './moving';
import type * as nearTypes from './near';
import { mm } from './plan';
import { BOARD_TOP, riserSlots } from './serverplan';

/** The riser's board: how far it starts before the rear wall, how long it is, its foot and its head (mm). */
const PCB = { gap: 12, len: 104, foot: BOARD_TOP + 4.6, top: 81 } as const;

/** The riser of a server `d` deep, with its cards by slot. */
export interface Riser extends movingTypes.Part {
  cards: (cardonriserTypes.CardOnRiser | null)[];
  /** Another card in the slot `i`, or none, in steps: the one that was there goes when the new one is built. */
  wear: (i: number, card: cardspotTypes.ServerCard | null) => Generator<void, cardonriserTypes.CardOnRiser | null>;
}

/** The board, its slots' bodies, the edge that stands in the mainboard's socket, the steel frame with its two grips. */
function frame(g: Group, d: number, L: kitTypes.Looks): Group[] {
  const slots = riserSlots({ d }),
    west = Math.min(...slots.map((s) => s.x)),
    // (with slots on one side only, the frame's sheet stands on the other)
    both = slots.some((s) => s.dir > 0),
    x = [west, west + 2] as const,
    z = [-d + PCB.gap, -d + PCB.gap + PCB.len] as const,
    gold = mat(0xd4_af_5f, { metalness: 1, roughness: 0.25 });
  g.add(
    block({ x, y: [PCB.foot, PCB.top], z }, L.pcb),
    block({ x: [x[0] + 0.2, x[1] - 0.2], y: [PCB.foot - 5, PCB.foot], z: [z[0] + 8, z[1] - 8] }, L.pcb),
    block({ x: [x[0] - 0.05, x[1] + 0.05], y: [PCB.foot - 4.6, PCB.foot - 0.4], z: [z[0] + 9, z[1] - 9] }, gold),
  );
  const top = [PCB.top, PCB.top + 1.2] as const,
    span = both ? ([x[0] - 26, x[1] + 26] as const) : ([x[0] - 30, x[1] + 12] as const);
  g.add(block({ x: span, y: top, z: [z[0] + 2, z[1] - 2] }, L.steel, 0.3));
  if (!both) {
    g.add(block({ x: [x[1] + 3, x[1] + 4.2], y: [PCB.foot + 6, PCB.top], z: [z[0] + 2, z[1] - 2] }, L.steel));
  }
  return [z[0] + 18, z[1] - 18].map((c) => {
    const grip = new Group();
    // (a ring that lies on the frame and stands up for a finger)
    grip.position.set(mm((span[0] + span[1]) / 2 - 8), mm(PCB.top + 1.7), mm(c));
    grip.add(
      block({ x: [0, 17], y: [-0.5, 0.9], z: [-7, -4.6] }, L.touch, 0.4),
      block({ x: [0, 17], y: [-0.5, 0.9], z: [4.6, 7] }, L.touch, 0.4),
      block({ x: [13.6, 17], y: [-0.5, 0.9], z: [-7, 7] }, L.touch, 0.4),
      block({ x: [-1.6, 1.2], y: [-0.5, 1.1], z: [-7.6, 7.6] }, L.satin, 0.4),
    );
    return settled(grip);
  });
}

/** The space of each slot, in which its card stands; the slots' own bodies go on `body`. */
const spacesOf = (d: number, body: Group, L: kitTypes.Looks): threeTypes.Object3D[] =>
  onFirstSlot(() =>
    riserSlots({ d }).map((s) => {
      const still = slotSpace(s, d);
      still.add(pcieSlot(railRect(), L.plastic));
      body.add(still);
      return slotSpace(s, d);
    }),
  );

/** What a riser is built with. `near`: the cards show their dies from near; `made`: hears of a card that is built for it. */
interface RiserFit {
  d: number;
  cards: readonly (cardspotTypes.ServerCard | null)[];
  near?: closeupTypes.NearHost | undefined;
  prepare?: nearTypes.Prepare | undefined;
  made: (root: threeTypes.Object3D, slot: number) => void;
}

/** How a card comes into the slot `i` of `spaces`, and into the list `cards`. */
const wearing = (o: RiserFit, spaces: readonly threeTypes.Object3D[], cards: Riser['cards']): Riser['wear'] =>
  function* wear(i, card) {
    const space = spaces[i],
      made = (live: threeTypes.Object3D): void => {
        o.made(live, i);
      },
      next = space && card ? yield* cardSteps(space, card, { host: o.near, prepare: o.prepare, made }) : null;
    cards[i]?.root.removeFromParent();
    cards[i] = next;
    return next;
  };

/** The riser with its cards, in the server's frame, a card a step. */
export function* riserSteps(o: RiserFit, L: kitTypes.Looks): Generator<void, Riser> {
  const { d } = o,
    root = new Group(),
    body = new Group(),
    grips = frame(body, d, L),
    spaces = spacesOf(d, body, L);
  root.name = 'server riser';
  root.add(settled(body), ...grips, ...spaces);
  const cards: Riser['cards'] = spaces.map(() => null),
    wear = wearing(o, spaces, cards);
  for (const i of spaces.keys()) {
    yield;
    yield* wear(i, o.cards[i] ?? null);
  }
  let at = -1;
  return {
    root,
    get anchors() {
      return [root, ...grips, ...cards.flatMap((c) => (c ? [c.root] : []))];
    },
    cards,
    wear,
    pose: (u) => {
      if (u !== at) {
        at = u;
        const p = moveAt(RISER, u);
        for (const g of grips) {
          g.rotation.z = 1.5 * p.grips;
        }
        root.position.y = mm(p.rise);
      }
    },
  };
}
