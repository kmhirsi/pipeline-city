// What the client orders say while the job log is shut: an order ended, or new offers came. Loaded with the cards (`OrderCards.tsx`).
import { effect } from '@preact/signals';
import { snapshot } from '@/app/store';
import { tellTrouble } from '@/core/ui/state';
import type { OrdersSnap } from '../../sim/orders/snapTypes';
import { orderNews } from './orderui';

/** The orders at the last snapshot of this game, and its tick. */
let before: { orders: OrdersSnap; tick: number } | null = null;

effect(() => {
  const s = snapshot.value;
  if (!s?.orders) {
    before = null;
    return;
  }
  // (a tick that goes back is another game: its orders are old news)
  const news = before && s.baseTick >= before.tick ? orderNews(before.orders, s.orders) : null;
  before = { orders: s.orders, tick: s.baseTick };
  if (news) {
    tellTrouble(news);
  }
});
