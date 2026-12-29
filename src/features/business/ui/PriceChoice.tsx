// The price for the type of client that is chosen. Each card says what it should change, before it is set.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { setPrice } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { PRICE_LEVELS, PRICES } from '../sim/config';
import type { Plan, TypeSnap } from '../sim/snapTypes';
import { premiumFact } from './facts';
import * as fmt from './format';
import { gainWords } from './outcome';
import { Choices, Say } from './parts';

const PRICE_NAMES = { cheap: 'Cheap', normal: 'Normal', premium: 'Premium' } as const;

/** What a price brings: the pay of a job, the jobs, and what it does to the profit. */
function PriceCard({ t, level, plan }: { t: TypeSnap; level: TypeSnap['price']; plan: Plan | undefined }): JSX.Element {
  const gain = plan && level !== t.price ? gainWords(t, plan) : { tone: '', text: 'Set now' };
  const pay = t.pay === null ? '' : `, ${fmt.dollars((t.pay / PRICES[t.price].pay) * PRICES[level].pay)} a job`;
  return (
    <>
      <b>
        {PRICE_NAMES[level]}
        {pay}
      </b>
      <span>{fmt.rate(plan?.jobs ?? 0)} jobs a min</span>
      <span class={`lap-tone ${gain.tone}`}>{gain.text}</span>
    </>
  );
}

/** A price is a standing choice. A card only shows what it would do; the button sets it. */
export function PriceChoice({ t }: { t: TypeSnap }): JSX.Element {
  const [pick, setPick] = useState(t.price);
  const { name } = CLIENT_TYPES[t.id];
  return (
    <div>
      <h3>
        2. Price for {name} <small>free, stays until you change it, clients follow in about 6 min</small>
      </h3>
      <Choices
        label={`Price for ${name}`}
        class="k3"
        value={pick}
        onPick={setPick}
        choices={PRICE_LEVELS.map((level, i) => ({
          value: level,
          body: <PriceCard t={t} level={level} plan={t.prices[i]} />,
        }))}
      />
      <div class="lap-set">
        {t.here && <Say fact={premiumFact(t)} />}
        {pick !== t.price && (
          <button
            type="button"
            class="k-btn sm primary"
            data-cue="ui_click"
            onClick={() => {
              setPrice(t.id, pick);
            }}
          >
            Set the {pick} price
          </button>
        )}
      </div>
    </div>
  );
}
