// The client orders in a save (`orders`), and the rules that accept offers (`accept`): both optional and additive, there once the player has used them. The file is untrusted: a
// block that is not whole is refused.

import type { Game } from '@/worker/game/game';
import { isAmount, isNat, isObj, isUint32 } from '@/worker/game/saveGuards';
import { checkAccept, restoreAccept, saveAccept } from '../acceptBook';
import type * as rules from '../acceptBook';
import type * as book from './book';
import { BATCH_PACE } from './config';

/** A deep copy as the save file holds it. */
// oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-return -- a JSON round trip of a `T` is a `T` for these plain records
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

interface SavedOrders extends rules.SavedAccept {
  orders?: book.OrderBook;
}

/** The save's part; nothing in a game that never took an order and set no rule. */
export const saveOrders = ({ orders, biz }: Game): SavedOrders => ({
  ...(orders.taken !== null && { orders: plain(orders) }),
  ...saveAccept(biz.accept),
});

/** Puts the save's part back into a fresh game (a `Game` method); without one the game keeps its empty book. */
export function restoreOrders(this: Game, saved: SavedOrders): void {
  if (saved.orders) {
    this.orders = plain(saved.orders);
  }
  this.biz.accept = restoreAccept(saved.accept);
}

const isTerms = (o: unknown): o is Record<string, unknown> =>
  isObj(o) &&
  typeof o['id'] === 'string' &&
  typeof o['client'] === 'string' &&
  typeof o['kind'] === 'string' &&
  o['kind'] in BATCH_PACE &&
  ['count', 'done'].every((k) => isNat(o[k])) &&
  isAmount(o['bonus']) &&
  (o['limit'] === null || isNat(o['limit']));

const isActive = (o: unknown): boolean =>
  isTerms(o) &&
  ['duration', 'startedAt', 'endsAt', 'sent'].every((k) => isNat(o[k])) &&
  isUint32(o['seed']) &&
  Array.isArray(o['keys']) &&
  o['keys'].every((k) => isNat(k));

const isEnded = (o: unknown): boolean =>
  isTerms(o) && isNat(o['tick']) && ['met', 'missed', 'stopped'].some((how) => how === o['how']);

export function checkOrders({ orders: x, accept }: { orders?: unknown; accept?: unknown }): void {
  checkAccept(accept);
  if (x === undefined) {
    return;
  }
  if (!isObj(x) || typeof x['taken'] !== 'string' || !Array.isArray(x['ended'])) {
    throw new Error('save: "orders" must be {active, taken, ended}');
  }
  if (x['active'] !== null && !isActive(x['active'])) {
    throw new Error('save: orders.active must be an order');
  }
  if (!x['ended'].every((o) => isEnded(o))) {
    throw new Error('save: orders.ended must be a list of ended orders');
  }
}
