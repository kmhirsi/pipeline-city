// The laptop's Marketing screen: one question (which clients do you want more of), the price and the campaign for them, and beside it what the choice
// should change. The places for the campaigns are on top, what they really did is at the bottom.

import type { JSX } from 'preact';
import type { MarketSnap } from '../sim/snapTypes';
import { Slots } from './Campaigns';
import { BudgetChoice } from './BudgetChoice';
import { laptopBudget, laptopType } from './laptopState';
import { Outcome } from './Outcome';
import { PriceChoice } from './PriceChoice';
import { Results } from './Results';
import { TypeChoice } from './TypeChoice';

export function Marketing({ m }: { m: MarketSnap }): JSX.Element | null {
  const budget = laptopBudget.value;
  const t = m.types.find((x) => x.id === laptopType.value && x.reached) ?? m.types[0];
  if (!t) {
    return null;
  }
  return (
    <>
      <Slots m={m} />
      <div class="lap-mk">
        <section class="lap-pick">
          <TypeChoice m={m} chosen={t.id} />
          <PriceChoice key={`${t.id} ${t.price}`} t={t} />
          <BudgetChoice m={m} t={t} budget={budget} />
          <Results m={m} />
        </section>
        <Outcome m={m} t={t} budget={budget} />
      </div>
    </>
  );
}
