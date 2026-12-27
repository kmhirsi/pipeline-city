// The choices of the marketing screen: a type of client, a price for it, and the budget and the length of a campaign.

import type { JSX } from 'preact';
import { setPrice } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { CAMPAIGN, PRICE_LEVELS, PRICES } from '../sim/config';
import type { CampaignPick, MarketSnap, TypeSnap } from '../sim/snapTypes';
import { premiumFact, typeState } from './facts';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { laptopType } from './laptopState';
import { Bar, Choices, Glyph, Say } from './parts';

export function TypeChoice({ m, busy }: { m: MarketSnap; busy: number }): JSX.Element {
  return (
    <div>
      <h3>Who do you want to reach?</h3>
      <Choices
        label="Type of client"
        class="k6"
        value={laptopType.value}
        onPick={(t) => {
          laptopType.value = t;
        }}
        choices={m.types.map((t) => {
          const state = typeState(t, m, busy);
          return {
            value: t.id,
            off: !t.reached,
            body: (
              <>
                <Glyph name={TYPE_ICON[t.id]} />
                <b>{CLIENT_TYPES[t.id].name}</b>
                <span class={`lap-tone ${state.tone}`}>{state.text}</span>
              </>
            ),
          };
        })}
      />
    </div>
  );
}

const PRICE_NAMES = { cheap: 'Cheap', normal: 'Normal', premium: 'Premium' } as const;

/** The price is a standing choice: a press sets it, and the clients learn of it over some minutes. */
export function PriceChoice({ t }: { t: TypeSnap }): JSX.Element {
  return (
    <div>
      <h3>
        Your price for {CLIENT_TYPES[t.id].name} <small>set at once, clients follow in minutes</small>
      </h3>
      <Choices
        label={`Your price for ${CLIENT_TYPES[t.id].name}`}
        class="k3"
        value={t.price}
        onPick={(price) => {
          setPrice(t.id, price);
        }}
        choices={PRICE_LEVELS.map((p, i) => ({
          value: p,
          body: (
            <>
              <b>{PRICE_NAMES[p]}</b>
              <span>
                {p === 'normal' ? 'usual pay' : `${fmt.change(PRICES[p].pay - 1)} pay`}, {fmt.rate(t.atPrice[i] ?? 0)} a
                min
              </span>
            </>
          ),
        }))}
      />
      {t.here && <Say fact={premiumFact(t)} />}
    </div>
  );
}

interface PickProps {
  pick: CampaignPick;
  set: (p: CampaignPick) => void;
}

function Budgets({ m, t, pick, set }: PickProps & { m: MarketSnap; t: TypeSnap }): JSX.Element {
  const most = Math.max(...t.adds, 0.01);
  return (
    <div>
      <h3>
        Budget a minute <small>and requests it adds</small>
      </h3>
      <Choices
        label="Budget a minute"
        class="k4"
        value={pick.budget}
        onPick={(budget) => {
          set({ ...pick, budget });
        }}
        choices={m.budgets.map((dollars, i) => ({
          value: i,
          body: (
            <>
              <b>{fmt.dollars(dollars)}</b>
              <span>{fmt.moreRate(t.adds[i] ?? 0)}</span>
              <Bar part={(t.adds[i] ?? 0) / most} />
            </>
          ),
        }))}
      />
    </div>
  );
}

function Lengths({ pick, set }: PickProps): JSX.Element {
  return (
    <div>
      <h3>How long?</h3>
      <Choices
        label="Length"
        class="k3"
        value={pick.length}
        onPick={(length) => {
          set({ ...pick, length });
        }}
        choices={CAMPAIGN.lengths.map((n, i) => ({
          value: i,
          body: (
            <>
              <b>{n}</b>
              <span>min</span>
            </>
          ),
        }))}
      />
    </div>
  );
}

export function BudgetChoice({ m, t, pick, set }: PickProps & { m: MarketSnap; t: TypeSnap }): JSX.Element {
  return (
    <div class="lap-two">
      <Budgets m={m} t={t} pick={pick} set={set} />
      <Lengths pick={pick} set={set} />
    </div>
  );
}
