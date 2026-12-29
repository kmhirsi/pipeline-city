// What the game keeps of the client orders: plain data, saved as it is once the player has taken one.

import type { OrderTerms } from './offers';

/** The order the player works on. */
export interface Order extends OrderTerms {
  /** Dollars the client adds when the order is met. */
  bonus: number;
  startedAt: number;
  endsAt: number;
  /** Makes the seeds of its jobs, and the jobs sent so far. */
  seed: number;
  sent: number;
  /** The ids of its jobs that the shop has now. */
  keys: number[];
  /** The jobs that count so far. */
  done: number;
  /** A rule of the player took it (`acceptRules.ts`). */
  auto?: true;
}

export interface EndedOrder extends Pick<Order, 'id' | 'kind' | 'client' | 'count' | 'done' | 'bonus' | 'limit'> {
  how: 'met' | 'missed' | 'stopped';
  tick: number;
}

export interface OrderBook {
  active: Order | null;
  /** The offer taken last: it is not on offer again. Null while the player never took one. */
  taken: string | null;
  /** The last orders that ended, the newest first. */
  ended: EndedOrder[];
}

export const newOrderBook = (): OrderBook => ({ active: null, taken: null, ended: [] });
