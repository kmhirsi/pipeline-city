// Game feature: what a server takes from its rack and its room, and what it does when that fails. Every export is a `Game` method (see game.ts). A PC has
// one supply and the room's own air, so the methods say nothing for it.

import { isServer, workingCpus, workingSupplies } from '..';
import { cordedBays } from '../serverBoot';
import type { Game } from '@/worker/game/game';

/**
 * The supply bays that have power: the cord is in. The room's circuits (`Business.site`, the power strip of each bay) take a bay out of this set when they
 * are dark: this is their one place in a machine.
 */
export function fedBays(this: Game): ReadonlySet<string> | undefined {
  return isServer(this.board) ? cordedBays(this.board, this.cables) : undefined;
}

/** The air at the front of a server, C, or undefined for the room of a PC. The room's climate (`Business.site`) says it here. */
export function inletC(this: Game): number | undefined {
  return undefined;
}

/** A server that lost its last supply is dark: the same hard power-off as the button. Call it before the parts draw. */
export function supplyTick(this: Game): void {
  if (this.powered && isServer(this.board) && workingSupplies(this.board, this.fedBays()).length === 0) {
    this.powerButton();
    this.note('fault', 'hard power-off: no supply of the server has power');
  }
}

/** One processor of a server burnt out in this tick (`before`: the ones that worked) and another one works: it starts again without the dead one. */
export function lostProcessor(this: Game, before: readonly string[]): string | null {
  const now = workingCpus(this.board);
  const lost = before.length > now.length && now.length > 0;
  return lost ? 'a processor burnt out' : null;
}
