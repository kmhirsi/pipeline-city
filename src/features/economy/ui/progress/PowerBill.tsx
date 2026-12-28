import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { fmtMoney, fmtNum, fmtTicks } from '@/core/ui/logic';
import { Fold } from '@/core/ui/panels/StatsFold';
import { meterKwh } from '../../sim/economy';

// The power bill (docs/GAME.md "The power bill"): the rate and the figures behind it. The Machine drawer shows it on its Power tab
// (`billOpen`); the Stats tab of the HUD has the short read-out that opens it (`HudChips.tsx`). Styles are in ui.css (the power bill section).

type Bill = NonNullable<Snapshot['bill']>;

function billMessage(b: Bill, baseTick: number): string {
  if (b.cut) {
    return 'The wall is cut. The bill is paid by itself once you have the money (sell a spare part if you must), then press power.';
  }
  if (b.unpaid > 0) {
    const when = b.cutTick === null ? 'soon' : `in ${fmtTicks(b.cutTick - baseTick)}`;
    return `Not enough money. The wall is cut ${when} unless the bill is paid.`;
  }
  return 'Bills are paid from your money by themselves. A bill you cannot pay cuts the wall after a short grace.';
}

/** The bill's figures, and what happens next. A game with no bill yet says so. */
export function BillDetails({ s }: { s: Snapshot }): JSX.Element {
  const b = s.bill;
  if (!b) {
    return (
      <section class="bill-pop">
        <h3>Power bill</h3>
        <div class="bill-msg">No power bill yet.</div>
      </section>
    );
  }
  return (
    <section id="bill-pop" class="bill-pop" aria-label="Power bill">
      <h3>Power bill</h3>
      <p class="bill-next">
        {b.nextTick === null ? (
          'The first bill comes some time after the first start.'
        ) : (
          <>
            <b>{fmtMoney(b.accruedCost)}</b> so far. The next bill comes in <b>{fmtTicks(b.nextTick - s.baseTick)}</b>.
          </>
        )}
      </p>
      {(b.cut || b.unpaid > 0) && <div class="bill-msg">{billMessage(b, s.baseTick)}</div>}
      <BillFigures b={b} s={s} />
    </section>
  );
}

const kwh = (wh: number): string => `${fmtNum(meterKwh(wh), 2)} kWh`;

/** What the bill is made of, folded. */
function BillFigures({ b, s }: { b: Bill; s: Snapshot }): JSX.Element {
  const rate = `${fmtMoney(b.ratePerWh / meterKwh(1))} per kWh`;
  return (
    <Fold title="The figures" note={rate}>
      <dl>
        <dt>Rate</dt>
        <dd>{rate}</dd>
        <dt>Meter</dt>
        <dd>each minute counts as an hour</dd>
        <dt>Drawing now</dt>
        <dd>{fmtNum(s.energy.wallW, 0)} W</dd>
        <dt>Since the last bill</dt>
        <dd>
          {kwh(b.accruedWh)} = {fmtMoney(b.accruedCost)}
        </dd>
        <dt>Bills come every</dt>
        <dd>{fmtTicks(b.periodTicks)}</dd>
        <dt>Last bill</dt>
        <dd>{b.last ? `${fmtMoney(b.last.amount)} (${kwh(b.last.wh)})` : 'none yet'}</dd>
        <dt>Paid so far</dt>
        <dd>{fmtMoney(b.paidTotal)}</dd>
        {b.unpaid > 0 && (
          <>
            <dt>Unpaid</dt>
            <dd class="bad">{fmtMoney(b.unpaid)}</dd>
          </>
        )}
      </dl>
      {!b.cut && b.unpaid <= 0 && <div class="bill-msg">{billMessage(b, s.baseTick)}</div>}
    </Fold>
  );
}
