/* oxlint-disable import/max-dependencies -- the PC's cards, their slots and their motion on a board of the server */
// A server's riser (docs/render/rack.md "Inside a server"): a board that stands on the mainboard and turns the card slots on their side, so that the PC's own cards
// lie flat in a server. It comes out with its cards on it; then a card comes out of it by the PC's own motion (`buildmotion.ts`). New: the riser and its frame.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
import { pcieSlot } from '../boardmodel3d';
import { motionFor, motionSeconds, poseAt, solidAt } from '../buildmotion';
import { card3d } from '../card3d';
import type * as cardtypes from '../cardtypes3d';
import { cardNear } from '../showcase/closeup';
import type * as closeupTypes from '../showcase/closeup';
import type * as fansTypes from '../fans3d';
import { workFixings } from '../motion/fixings';
import { onFirstSlot, railRect, slotSpace } from './cardspot';
import type * as cardspotTypes from './cardspot';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { RISER, moveAt } from './moves';
import { Solid } from './moving';
import type * as movingTypes from './moving';
import { mm } from './plan';
import { BOARD_TOP, riserSlots } from './serverplan';

/** The riser's board: how far it starts before the rear wall, how long it is, its foot and its head (mm). */
const PCB = { gap: 12, len: 104, foot: BOARD_TOP + 4.6, top: 81 } as const;

/** The PC's card without its die art. */
const plainCard = (card: cardspotTypes.ServerCard): Pick<cardtypes.Card3D, 'root' | 'spins'> =>
  card3d({ ...card, slot: 0 }, (parent) => {
    const none = new Group();
    parent.add(none);
    return none;
  });

/** A card on the riser. */
interface RiserCard {
  root: threeTypes.Group;
  spins: fansTypes.Spin[];
  pose: (u: number) => void;
}

/** The card in the slot's space: it moves there as it does in the PC. */
function cardIn(space: threeTypes.Group, card: cardspotTypes.ServerCard, near?: closeupTypes.NearHost): RiserCard {
  const { root: model, spins } = onFirstSlot(() => (near ? cardNear(near, { ...card, slot: 0 }) : plainCard(card))),
    root = new Group(),
    m = motionFor(card.kind),
    whole = motionSeconds(m),
    solid = new Solid([root]);
  root.name = `server card ${card.visual}`;
  root.add(model);
  space.add(root);
  let at = -1;
  return {
    root,
    spins,
    pose: (u) => {
      if (u === at) {
        return;
      }
      at = u;
      const s = u * whole;
      workFixings([root], m, s);
      root.position.set(...poseAt(m, s).offset);
      solid.set(solidAt(m, s));
    },
  };
}

/** The riser of a server `d` deep, with its cards by slot. */
export interface Riser extends movingTypes.Part {
  cards: (RiserCard | null)[];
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

/** The riser with its cards, in the server's frame. `near`: the cards show their dies from near. */
export function riser(
  o: { d: number; cards: readonly (cardspotTypes.ServerCard | null)[]; near?: closeupTypes.NearHost | undefined },
  L: kitTypes.Looks,
): Riser {
  const { d, near } = o,
    root = new Group(),
    body = new Group(),
    grips = frame(body, d, L),
    slots = riserSlots({ d });
  root.name = 'server riser';
  const spaces = onFirstSlot(() =>
    slots.map((s) => {
      const space = slotSpace(s, d),
        still = slotSpace(s, d);
      still.add(pcieSlot(railRect(), L.plastic));
      body.add(still);
      return space;
    }),
  );
  root.add(settled(body), ...grips, ...spaces);
  const cards = slots.map((_, i) => {
    const card = o.cards[i],
      space = spaces[i];
    return card && space ? cardIn(space, card, near) : null;
  });
  let at = -1;
  return {
    root,
    anchors: [root, ...grips, ...cards.flatMap((c) => (c ? [c.root] : []))],
    cards,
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
