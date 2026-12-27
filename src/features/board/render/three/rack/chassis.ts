// A server's shell (docs/render/rack.md): its floor, its sides with the inner rails, its front, its rear, the brackets of its cards. Shut, a server is this, its
// lid and the ends of what comes off it.
import { Group } from 'three';
import { slotTail } from './cardspot';
import type * as cardspotTypes from './cardspot';
import { serverFront } from './front';
import { block, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { SERVER } from './plan';
import type * as planTypes from './plan';
import { serverRear } from './rear';
import { riserSlots } from './serverplan';

/** The floor, the two sides and the inner rail on each. */
function chassisOf(L: kitTypes.Looks, d: number): Group {
  const g = new Group(),
    { w, h, sheet } = SERVER,
    half = w / 2,
    wall = { x: [half - sheet, half] as const, y: [0, h - sheet] as const, z: [-d, 0] as const },
    rail = { x: [half, half + 2.6] as const, y: [h / 2 - 15, h / 2 + 15] as const, z: [-d + 4, -8] as const };
  g.add(block({ x: [-half, half], y: [0, sheet], z: [-d, 0] }, L.steel));
  g.add(block(wall, L.steel), block(mirrored(wall), L.steel), block(rail, L.bright), block(mirrored(rail), L.bright));
  // the lever on each rail that lets the server off it
  const lever = { x: [half + 2.5, half + 3.4] as const, y: [h / 2 - 4, h / 2 + 4] as const, z: [-96, -64] as const };
  g.add(block(lever, L.touch, 0.3), block(mirrored(lever), L.touch, 0.3));
  return g;
}

/** The shell of a server, and the brackets of its cards: they are apart until the cards themselves are built. */
export function shellOf(
  L: kitTypes.Looks,
  plan: planTypes.Chassis,
  cards: readonly (cardspotTypes.ServerCard | null)[],
): { shell: Group; brackets: Group } {
  const shell = chassisOf(L, plan.d),
    brackets = new Group();
  shell.add(serverFront(L), serverRear(L, plan));
  for (const [i, s] of riserSlots(plan).entries()) {
    const card = cards[i] ?? null;
    (card ? brackets : shell).add(slotTail(s, plan.d, card));
  }
  return { shell: settled(shell), brackets: settled(brackets) };
}
