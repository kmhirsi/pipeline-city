// One press of the next step (docs/UI.md "The next step"): a part is bought and fitted, or it comes out, and the machine starts again by itself. A part that does not go
// in goes back to the shop. The exports are `Game` methods (`shop.ts` re-exports them, see game.ts).
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

interface FitOrder {
  /** The part, by its spec. One that lies in Parts already is not bought again. */
  id: string;
  /** Its place; without one it goes where `install` puts it. */
  slotId?: string | undefined;
}

/** How long a machine stays off after a part came out (ticks), as after a swap. */
const PAUSE = 3;

const isQueued = ({ biz }: Game, invId: string): boolean =>
  biz.machines.some((m) => m.pendingSwaps.some((p) => p.invId === invId));

/** Plugs the cables that the new part needs (the leads of a card), and starts a machine that ran before. In the first build the player plugs them. */
function finish(g: Game, ran: boolean): void {
  if (g.powered || g.startsIn > 0 || !g.progress.poweredOn) {
    return;
  }
  for (const cable of g.missingCables()) {
    g.connectCable(cable);
  }
  if (ran && g.startBlock() === null) {
    g.startsIn = PAUSE;
  }
}

/** Buys the part when Parts has none, and puts it in. */
export function buyFit(this: Game, { id, slotId }: FitOrder): Result {
  const spare = this.inventory.find((i) => i.spec === id && !isQueued(this, i.id)),
    bought = spare ? null : this.purchase(id);
  if (bought?.ok === false) {
    return bought;
  }
  const invId = spare?.id ?? bought?.invId ?? '';
  if (!this.inventory.some((i) => i.id === invId)) {
    return { ok: true }; // (an internet plan or a thing of the room works at once)
  }
  const ran = this.powered,
    fit = this.fitParts([{ invId, slotId }]);
  if (fit.ok || !this.inventory.some((i) => i.id === invId)) {
    finish(this, ran);
    return { ok: true };
  }
  if (bought) {
    this.undoDeal();
  }
  return fit;
}

/** Takes the part of this place out, into Parts. A machine that runs goes off for it and starts again: the jobs at work start over. */
export function takeOut(this: Game, slotId: string): Result {
  const part = this.board.devices.find((d) => d.slot === slotId),
    ran = this.powered;
  if (!part) {
    return { ok: false, reason: 'there is no part in this place' };
  }
  if (ran) {
    this.powerButton();
  }
  const out = this.uninstall(part.id);
  if (ran && this.startBlock() === null) {
    this.startsIn = PAUSE;
  }
  return out.ok ? { ok: true } : out;
}
