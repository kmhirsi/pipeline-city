// Game feature: a fitted part goes to another place of the same machine. Every export is a `Game` method (see game.ts).
import { fittedRadiator, radiatorSlot } from '../board';
import type * as boardTypes from '../board';
import { sideRefusal } from '../radiatorMove';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/** Puts the radiator on this side of the case, with its cables and with every fan left on its mount. Only while the machine is off. */
export function placeRadiator(this: Game, side: boardTypes.RadiatorSide): Result {
  const rad = fittedRadiator(this.board),
    no = sideRefusal(this.board, side);
  if (this.powered) {
    return { ok: false, reason: 'power the machine off first' };
  }
  if (no !== null || !rad) {
    return { ok: false, reason: no ?? 'no radiator is fitted' };
  }
  rad.dev.slot = radiatorSlot(side);
  this.afterBoardChange();
  this.note('install', `the radiator is at the ${side} of the case now`);
  return { ok: true };
}

/**
 * The player moves the radiator, as `swapInstall` fits a part: at once while the machine is off, in one restart when it has no job, and with the parts that wait
 * when it has one. A move back to the side where it still is takes the waiting move out.
 */
export function moveRadiator(this: Game, side: boardTypes.RadiatorSide): Result<{ pending: boolean }> {
  const rad = fittedRadiator(this.board),
    waits = this.pendingSwaps.find((p) => p.side !== undefined);
  if (waits && rad?.side === side) {
    const r = this.cancelSwap(waits.invId);
    return r.ok ? { ok: true, pending: false } : r;
  }
  const no = sideRefusal(this.board, side);
  if (no !== null || !rad) {
    return { ok: false, reason: no ?? 'no radiator is fitted' };
  }
  if (waits) {
    return { ok: false, reason: 'the radiator is already waiting to be moved' };
  }
  const move = { invId: rad.dev.id, slotId: radiatorSlot(side), side };
  if (!this.powered) {
    const r = this.placeRadiator(side);
    this.shareRestart();
    return r.ok ? { ok: true, pending: false } : r;
  }
  if (this.jobInFlight()) {
    this.pendingSwaps.push(move);
    this.note('install', `the radiator will be moved to the ${side} as soon as the job is done`);
    return { ok: true, pending: true };
  }
  return this.swapNow({ ...move, name: 'Radiator' });
}
