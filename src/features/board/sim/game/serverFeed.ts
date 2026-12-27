// Game feature: what a server takes from its rack and its room, and what it does when that fails. Every export is a `Game` method (see game.ts). A PC has
// one supply and the room's own air, so the methods say nothing for it.

import { isServer, workingCpus, workingSupplies } from '..';
import type { Game } from '@/worker/game/game';
import { cutDark, fedSlots } from '../../../site/sim/machines';

/**
 * The supply bays that have power: the cord is in, and its outlet is live (features/site: a circuit, or the battery supply of the rack). This is the one place
 * of the room's power in a machine.
 */
export function fedBays(this: Game): ReadonlySet<string> | undefined {
  return isServer(this.board) ? fedSlots(this) : undefined;
}

/** The air that goes into a machine, C: the room's. */
export function inletC(this: Game): number {
  return this.biz.site.climate.airC;
}

/** A server that lost its last supply is dark: the same hard power-off as the button. Call it before the parts draw. */
export function supplyTick(this: Game): void {
  if (this.powered && isServer(this.board) && workingSupplies(this.board, this.fedBays()).length === 0) {
    cutDark([this]); // (a dead outlet, as when its battery supply is sold in the dark: it starts again with the power)
    if (this.powered) {
      this.powerButton();
    }
    this.note('fault', 'hard power-off: no supply of the server has power');
  }
}

/** One processor of a server burnt out in this tick (`before`: the ones that worked) and another one works: it starts again without the dead one. */
export function lostProcessor(this: Game, before: readonly string[]): string | null {
  const now = workingCpus(this.board);
  const lost = before.length > now.length && now.length > 0;
  return lost ? 'a processor burnt out' : null;
}
