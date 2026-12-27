// The laptop's Marketing screen: who to reach, at what price, with what campaign, and what that should bring.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { forecast } from '../sim/forecast';
import type { BusinessSnap, CampaignPick, MarketSnap } from '../sim/snapTypes';
import { Campaigns } from './Campaigns';
import { BudgetChoice, PriceChoice, TypeChoice } from './Choose';
import { laptopType } from './laptopState';
import { Result } from './Result';

export function Marketing({ b, m }: { b: BusinessSnap; m: MarketSnap }): JSX.Element | null {
  const [pick, setPick] = useState<CampaignPick>({ budget: 1, length: 1 });
  const { busy } = b.accounts;
  const t = m.types.find((x) => x.id === laptopType.value && x.reached) ?? m.types[0];
  if (!t) {
    return null;
  }
  return (
    <div class="lap-mk">
      <section class="lap-pick">
        <TypeChoice m={m} busy={busy} />
        <PriceChoice t={t} />
        <BudgetChoice m={m} t={t} pick={pick} set={setPick} />
      </section>
      <Result m={m} t={t} f={forecast(m, busy, { type: t, ...pick })} pick={pick} />
      <Campaigns m={m} />
    </div>
  );
}
