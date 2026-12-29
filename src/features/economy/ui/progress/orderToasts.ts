// What the client orders and the contracts say while the Jobs window is shut: an order ended, new offers came, a read was missed. Loaded with the page (`ContractsTab.tsx`).
import { effect } from '@preact/signals';
import { snapshot } from '@/app/store';
import { tellTrouble } from '@/core/ui/state';
import type { Hint } from '@/core/ui/logicHints';
import type { Snapshot } from '@/worker/protocol';
import { contractNews } from '../contracts/news';
import { orderNews } from './orderui';

/** The orders and the contracts at the last snapshot of this game, and its tick. */
interface Seen {
  orders: Snapshot['orders'];
  contracts: Snapshot['contracts'];
  tick: number;
}
let before: Seen | null = null;

function newsOf(was: Seen, now: Seen): Hint | null {
  const orders = was.orders && now.orders ? orderNews(was.orders, now.orders) : null;
  return contractNews(was, now) ?? orders;
}

effect(() => {
  const s = snapshot.value;
  if (!s) {
    before = null;
    return;
  }
  const was = before,
    now = { orders: s.orders, contracts: s.contracts, tick: s.baseTick };
  before = now;
  // (a tick that goes back is another game: its orders are old news)
  const news = was && now.tick >= was.tick ? newsOf(was, now) : null;
  if (news) {
    tellTrouble(news);
  }
});
