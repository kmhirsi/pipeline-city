// The shape of the client orders in the snapshot. Types only.

import type { EndedOrder } from './book';
import type { OrderTerms } from './offers';

export interface OrderOfferSnap extends OrderTerms {
  bonus: number;
  /** Base ticks until the offer goes away. */
  left: number;
  /** What the PC lacks for these jobs. */
  missing: string[];
}

export interface OrderSnap extends OrderTerms {
  bonus: number;
  done: number;
  /** Base ticks until its time is over. */
  left: number;
}

export interface OrdersSnap {
  offers: OrderOfferSnap[];
  active: OrderSnap | null;
  ended: EndedOrder[];
  /** The player has taken an order before. */
  known: boolean;
}
