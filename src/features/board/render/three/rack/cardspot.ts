/* oxlint-disable import/max-dependencies -- where the PC's cards, blanks and slots meet a server */
// Where a card stands in a server (docs/render/rack.md "Inside a server"): the PC's cards, blanks and slots are built in the PC's board space, on its first slot; here is
// the group that lays that space on a slot of the riser. The card's bracket is in the server's rear wall.
import { Group, Matrix4, Vector3 } from 'three';
import type * as threeTypes from 'three';
import type * as geometryTypes from '@/core/render/three/geometry';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { NIC_BRACKET_X, PCIE_RAILS, nicY } from '../../layout/layout';
import { cardBracket } from '../cardbracket3d';
import { HINGE_Z, slotBlank } from '../card3d';
import { placeCard } from '../cardpcb3d';
import type * as cardTypes from '../cardtypes3d';
import { withLayout } from '../showcase/stand';
import { plainer } from './kit';
import { mm } from './plan';
import type * as serverplanTypes from './serverplan';
import { slotBack } from './slotback';

/** A card a server takes. */
export type ServerCard = Pick<cardTypes.CardSlot, 'kind' | 'visual'>;

/** Runs `build` with the PC's layout its cards are made for: they all stand on its first slot. */
export const onFirstSlot = withLayout;

/** The PC's board space laid on the slot `s` of a server `d` deep: x to the front, the board's normal the way the card lies. */
export function slotSpace({ x, dir, y }: serverplanTypes.RiserSlot, d: number): Group {
  const g = new Group(),
    out = new Vector3(dir, 0, 0),
    along = new Vector3(0, 0, 1),
    up = new Vector3(0, -dir, 0);
  g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(along, up, out));
  const home = new Vector3(NIC_BRACKET_X, -nicY(0), BOARD_Z).applyQuaternion(g.quaternion);
  g.position.set(mm(x), mm(y), -mm(d + 0.1)).sub(home);
  return g;
}

/** The slot's rail in that space, as the PC's board has it. */
export const railRect = (): geometryTypes.RectLike => PCIE_RAILS[0] ?? { x: 0, y: 0, w: 2030, h: 60 };

/** What the rear wall shows of a slot: the bracket of the card in it, or the PC's cover of an empty slot. */
export function slotTail(slot: serverplanTypes.RiserSlot, d: number, card: ServerCard | null): threeTypes.Group {
  return onFirstSlot(() => {
    const g = slotSpace(slot, d);
    if (card) {
      // (a bracket is built lying, as its card is, and stood up on the slot's line: `card3d.ts`)
      const hinge = new Group(),
        lying = new Group(),
        place = placeCard({ ...card, slot: 0 });
      hinge.position.set(0, -nicY(0), HINGE_Z);
      hinge.rotation.x = -Math.PI / 2;
      lying.position.set(0, nicY(0), -HINGE_Z);
      cardBracket(lying, place);
      slotBack(lying, place);
      hinge.add(lying);
      g.add(plainer(hinge));
    } else {
      const blank = slotBlank(nicY(0), 0x95_9a_a3);
      g.add(plainer(blank));
    }
    return g;
  });
}
