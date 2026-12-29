// The campaign for the type of client that is chosen. Each size says what it should change, before it is started.

import type { JSX } from 'preact';
import { CLIENT_TYPES } from '../sim/clientTypes';
import type { CampaignPlan, MarketSnap, TypeSnap } from '../sim/snapTypes';
import * as fmt from './format';
import { laptopBudget } from './laptopState';
import { gainWords, runningNow } from './outcome';
import { Choices } from './parts';

const SIZES = ['Small', 'Medium', 'Large'] as const;

/** The plans that a card shows: with both places taken, the one that takes the better place. */
function planAt(t: TypeSnap, budget: number): CampaignPlan | undefined {
  return t.campaigns
    .filter((p) => p.budget === budget)
    .toSorted((a, z) => (z.gain ?? 0) - (a.gain ?? 0))
    .at(0);
}

export function BudgetChoice({ m, t, budget }: { m: MarketSnap; t: TypeSnap; budget: number }): JSX.Element {
  const { name } = CLIENT_TYPES[t.id];
  const own = runningNow(m).find((c) => c.type === t.id);
  return (
    <div>
      <h3>
        3. Campaign for {name} <small>paid each minute, runs until you stop it</small>
      </h3>
      <Choices
        label="Size of the campaign"
        class="k3"
        value={budget}
        onPick={(size) => {
          laptopBudget.value = size;
        }}
        choices={m.budgets.map((dollars, i) => {
          const plan = planAt(t, i);
          const gain = plan && t.here ? gainWords(t, plan) : { tone: '', text: '' };
          const isOwn = own?.budget === dollars;
          return {
            value: i,
            body: (
              <>
                <b>
                  {SIZES[i]}, {fmt.dollars(dollars)} a min
                </b>
                <span>
                  {fmt.moreRate((plan?.jobs ?? t.jobs) - t.jobs)} {name} jobs
                </span>
                <span class={`lap-tone ${isOwn ? 'ok' : gain.tone}`}>{isOwn ? 'Runs now' : gain.text}</span>
              </>
            ),
          };
        })}
      />
      <p class="lap-note">
        All numbers are a minute and estimates. The profit counts the budget and the other work that you lose.
      </p>
    </div>
  );
}
