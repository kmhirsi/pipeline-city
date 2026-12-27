// One base tick of the business. The order of the parts decides which random number each of them draws, so it is part of every save: do not move them.

import { tickSite } from '../../features/site/sim/siteTick';
import type { Business } from './business';

export function tickBusiness(biz: Business): void {
  const { machines, first } = biz;
  biz.baseTick++;
  // The clients and the power company. These are `Game` methods that read the whole business: the first machine speaks for it.
  first.billTick();
  for (const g of machines) {
    g.applyPendingSwap();
  }
  first.arrivals();
  first.expireKeys();
  first.contractTick();
  first.orderTick();
  // The machines, in the order they were bought.
  for (const g of machines) {
    biz.running = g;
    g.machineTick();
  }
  first.netTick();
  for (const g of machines) {
    biz.running = g;
    g.syncRates(true);
  }
  biz.running = null;
  first.tradeTick();
  tickSite(biz);
}
