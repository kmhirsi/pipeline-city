// The places for campaigns, on top of the marketing screen: how many run, why there are no more, and the button that stops one.

import type { JSX } from 'preact';
import { stopPromotion } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { CAMPAIGN } from '../sim/config';
import type { CampaignSnap, MarketSnap } from '../sim/snapTypes';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { LIMIT, runningNow } from './outcome';
import { Glyph } from './parts';

/** How long it runs, and when it ends if it does so by itself. */
const timeOf = (c: CampaignSnap): string =>
  c.minutesLeft === null ? `${fmt.minutes(c.startedAgo)} so far` : `ends in ${fmt.minutes(c.minutesLeft)}`;

function Running({ c }: { c: CampaignSnap }): JSX.Element {
  const { name } = CLIENT_TYPES[c.type];
  return (
    <li class="lap-slot">
      <Glyph name={TYPE_ICON[c.type]} size={22} />
      <span>
        <b>{name}</b>
        <small>
          {fmt.dollars(c.budget)} a min, {timeOf(c)}
        </small>
      </span>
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
    </li>
  );
}

export function Slots({ m }: { m: MarketSnap }): JSX.Element {
  const running = runningNow(m);
  const free = Math.max(0, CAMPAIGN.atOnce - running.length);
  return (
    <section class="lap-slots">
      <div>
        <h3>
          Campaigns: {running.length} of {CAMPAIGN.atOnce} running
        </h3>
        <p>{LIMIT}</p>
      </div>
      <ul>
        {running.map((c) => (
          <Running key={c.id} c={c} />
        ))}
        {Array.from({ length: free }, (_, i) => (
          <li key={`free ${i}`} class="lap-slot free">
            <Glyph name="plus" size={22} />
            <span>
              <b>Free</b>
              <small>
                {running.length + i === 0 ? 'Pick below, then press Start' : 'A second one weakens the first'}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
