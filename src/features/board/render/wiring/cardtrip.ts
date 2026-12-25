// One trip of a word over the motherboard and a card: the two lights wait for each other. The card's light (`NicTraceView`) keeps the pace: when a frame or a copied block leaves, it asks the board's
// messages (`Live`) for their half (`askBoard`, `takeAsks`), so the board sends none of its own for that slot (`cardLeads`). A word the CPU itself reads out of a card is told of on both sides at
// once: the board's trace then waits for the card's copper (`setCardOut`, `cardWait`).
import { tripMs } from './busflow';
import { busesNow } from './buses';
import { resolve, slotChain } from './busmap';
import type * as busmapTypes from './busmap';

/** The board's half of a trip: toward the card in `slot` or away from it, after `wait` ms. */
export interface CardAsk {
  slot: string;
  toCard: boolean;
  wait: number;
}

/** The asks kept while no board takes them. */
const MAX_ASKS = 16;
/** A card's light that has not run for this long (ms) leads no more (its world is not drawn). */
const LEAD_MS = 500;

const out = new Map<string, number>(),
  ledAt = new Map<string, number>();
let asks: CardAsk[] = [];

/** How long the motherboard's own traces take from the CPU to `slot` (ms), a leg after the other. */
export const boardMs = (slot: string): number =>
  resolve(new Map(busesNow().map((b) => [b.id, b])), slotChain(slot, true)).reduce(
    (ms, leg) => ms + tripMs(leg.lanes),
    0,
  );

/** The card's light in `slot` runs at `now` (real ms). */
export const leadBoard = (slot: string, now: number): void => {
  ledAt.set(slot, now);
};

/** Whether the light of the card in `slot` asks for the board's messages, so that the board sends none of its own. */
export const cardLeads = (slot: string, now = performance.now()): boolean =>
  now - (ledAt.get(slot) ?? -Infinity) < LEAD_MS;

export function askBoard(ask: CardAsk): void {
  asks = [...asks.slice(1 - MAX_ASKS), ask];
}

/** The asks since the last call. */
export function takeAsks(): CardAsk[] {
  const got = asks;
  asks = [];
  return got;
}

/** The last word that left the card in `slot` takes `ms` on the card's own copper (0: the card does not show it). */
export const setCardOut = (slot: string, ms: number): void => {
  out.set(slot, ms);
};

/** The wait before the first of `hops` starts: a message that comes out of a card's slot waits for the card, every other leaves at once. */
export function cardWait([first]: readonly busmapTypes.Hop[]): number {
  const pick = first?.pick;
  if (first?.bus !== 'pcie' || first.dir !== -1 || typeof pick !== 'object' || !('header' in pick)) {
    return 0;
  }
  return out.get(pick.header) ?? 0;
}
