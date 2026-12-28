// Game feature: the power bill. A flat rate on the energy the wall gives the machine, issued every period, taken from the
// money by itself, and an unpaid bill cuts the wall after a grace period (docs/GAME.md "The power bill"). Every export is a
// `Game` method (see game.ts).

import { cutDark, darkReason, hasPower } from '../../site/sim/machines';
import { cents, meterKwh, usd } from './economy';
import type { Game } from '@/worker/game/game';
import type { BillSnap } from '@/worker/game/types';

/** Whether this game has a bill: not the sandbox (no money), and only with a rate. */
export function billActive(this: Game): boolean {
  return !this.sandbox && this.cfg.powerRatePerWh > 0;
}

/** Energy the wall has given the machines and the air conditioner since the last bill (Wh): each has its own meter, the bill is one. The rent pays the small things. */
export function unbilledWh(this: Game): number {
  const { machines, site } = this.biz;
  return Math.max(0, machines.reduce((sum, g) => sum + g.wattTicks, site.climate.wattTicks) / 3600 - this.billedWh);
}

/** Dollars for some energy, rounded up to the cent. */
function cost(g: Game, wh: number): number {
  return wh > 1e-9 ? Math.ceil(100 * wh * g.cfg.powerRatePerWh - 1e-9) / 100 : 0;
}

/** One base tick of the bill: issue it when the period is up, pay what the money covers, cut the wall when the grace is over. */
export function billTick(this: Game): void {
  if (!this.billActive()) {
    return;
  }
  if (this.nextBillTick === null) {
    if (this.firstBootTick === null) {
      return; // the clock starts with the first power-on
    }
    this.nextBillTick = this.baseTick + this.cfg.billPeriodTicks;
  }
  if (this.baseTick >= this.nextBillTick) {
    const wh = this.unbilledWh();
    const amount = cost(this, wh);
    this.billedWh += wh;
    this.nextBillTick = this.baseTick + this.cfg.billPeriodTicks;
    if (amount > 0) {
      this.lastBill = { tick: this.baseTick, wh, amount };
      this.unpaid = cents(this.unpaid + amount);
      this.unpaidSince ??= this.baseTick;
      this.note('bill', `power bill: ${usd(amount)} for ${meterKwh(wh).toFixed(1)} kWh`);
    }
  }
  if (this.unpaid > 0 && this.money >= this.unpaid) {
    this.money -= this.unpaid;
    this.billPaid = cents(this.billPaid + this.unpaid);
    this.note('bill', `paid the power bill: ${usd(this.unpaid)}`);
    this.unpaid = 0;
    this.unpaidSince = null;
    if (this.powerCut) {
      this.powerCut = false;
      this.note('power', 'the power company reconnected the wall (press power to start)');
    }
  }
  if (this.unpaid > 0 && !this.powerCut && this.baseTick >= (this.cutTick() ?? Infinity)) {
    this.powerCut = true;
    this.note('fault', `the power company cut the wall: the ${usd(this.unpaid)} bill is unpaid`);
    cutDark(this.biz.machines); // a hard power-off, like pulling the cord
  }
}

/** The tick the wall is cut for the unpaid bill, or null with nothing unpaid. */
export function cutTick(this: Game): number | null {
  return this.unpaid > 0 && this.unpaidSince !== null ? this.unpaidSince + this.cfg.billGraceTicks : null;
}

/** Why this machine has no power (the power button's refusal), or null: the bill, or its breaker. A battery supply can carry a server through both. */
export function cutReason(this: Game): string | null {
  return this.powerCut && !hasPower(this)
    ? `the power company cut the wall: the ${usd(this.unpaid)} bill is unpaid (it is paid once you have the money)`
    : darkReason(this);
}

export function billSnap(this: Game): BillSnap | null {
  if (!this.billActive()) {
    return null;
  }
  const wh = this.unbilledWh();
  return {
    ratePerWh: this.cfg.powerRatePerWh,
    periodTicks: this.cfg.billPeriodTicks,
    nextTick: this.nextBillTick,
    accruedWh: wh,
    accruedCost: cost(this, wh),
    unpaid: this.unpaid,
    cutTick: this.cutTick(),
    cut: this.powerCut,
    last: this.lastBill && { ...this.lastBill },
    paidTotal: this.billPaid,
  };
}
