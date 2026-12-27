// The view goes with the focus to a server in its rack, and back to a PC (docs/render/interact.md "The racks").
import { inView } from '@/app/machinesView';
import { flyToCase } from './flights';
import { atMachine } from './machineview';
import { spotOf } from './pcs';
import { flyToRack } from './rackview';
import { flyToSight } from './serversights';
import { serverInView } from './serverview';
import type { Scope } from './types';

/** Flies to the server in view, by the front it has in its rack; false: a PC is in view, or that rack does not stand yet. */
export function flyToServer(s: Scope): boolean {
  const at = serverInView()?.rack;
  return at !== undefined && (flyToSight(s, 'front') || flyToRack(s, `rack.${at.id}.u${at.unit}`));
}

/**
 * The view follows the focus to a server, and back to the PC that had it before. A game starts in the room; one that was saved with a server in
 * view goes on to it once its rack stands.
 */
export function followServer(s: Scope): void {
  const { cam, held } = s,
    { racks } = held,
    server = serverInView()?.id ?? null;
  if (cam.menu || racks.seen === undefined) {
    racks.seen = null;
  } else if (server !== racks.seen && (server === null || flyToServer(s))) {
    racks.seen = server;
    if (server === null && inView.peek() === held.focus && !atMachine(cam.goal, spotOf(held))) {
      flyToCase(s);
    }
  }
}
