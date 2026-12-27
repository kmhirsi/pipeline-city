// The campaigns that run, or that still have an effect: what each one cost and brought.

import type { JSX } from 'preact';
import { stopPromotion } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { CAMPAIGN } from '../sim/config';
import type { CampaignSnap, MarketSnap } from '../sim/snapTypes';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { Glyph } from './parts';

function CampaignRow({ c }: { c: CampaignSnap }): JSX.Element {
  const { name } = CLIENT_TYPES[c.type];
  const net = c.brought - c.spent;
  return (
    <li class="lap-camp">
      <span class="lap-who">
        <Glyph name={TYPE_ICON[c.type]} size={22} />
        <b>{name}</b>
      </span>
      <span>
        <b>{c.over ? 'Ended' : `${fmt.minutes(c.minutesLeft)} left`}</b>
        <small>{c.over ? 'its effect fades' : `${fmt.dollars(c.budget)} a minute`}</small>
      </span>
      <span>
        <b>{fmt.moreRate(c.adds)}</b>
        <small>requests a minute</small>
      </span>
      <span>
        <b class={net < 0 ? 'warn' : 'ok'}>{fmt.gain(net)} so far</b>
        <small>
          brought {fmt.dollars(c.brought)}, cost {fmt.dollars(c.spent)}
        </small>
      </span>
      {!c.over && (
        <button
          type="button"
          class="k-btn sm"
          data-cue="ui_click"
          aria-label={`Stop the ${name} campaign`}
          onClick={() => {
            stopPromotion(c.id);
          }}
        >
          Stop
        </button>
      )}
    </li>
  );
}

export function Campaigns({ m }: { m: MarketSnap }): JSX.Element {
  // (an ended campaign stays on the list while its effect fades)
  const shown = m.campaigns.filter((c) => !c.over || c.adds > 0.01);
  const two = shown.filter((c) => !c.over).length > 1;
  return (
    <section class="lap-run">
      <h3>
        Running now{' '}
        {two && <small>two at once share the audience: each does {fmt.percent(1 - CAMPAIGN.shared)} less</small>}
      </h3>
      {shown.length === 0 ? (
        <p class="lap-none">No campaign runs. You pay a campaign as it runs, and you can stop it at any time.</p>
      ) : (
        <ul>
          {shown.map((c) => (
            <CampaignRow key={c.id} c={c} />
          ))}
        </ul>
      )}
    </section>
  );
}
