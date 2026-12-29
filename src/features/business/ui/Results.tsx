// What the campaigns really did: the shop since the start of each one against the minutes before it.

import type { JSX } from 'preact';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { CAMPAIGN } from '../sim/config';
import type { CampaignSnap, MarketSnap } from '../sim/snapTypes';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { resultWords } from './outcome';
import { Glyph } from './parts';

/** So many of them fit, the last ones first. */
const SHOWN = 4;

function Change({ label, from, to }: { label: string; from: string; to: string }): JSX.Element {
  return (
    <span>
      <b>
        {from} → {to}
      </b>
      <small>{label}</small>
    </span>
  );
}

function ResultRow({ c }: { c: CampaignSnap }): JSX.Element {
  const { name } = CLIENT_TYPES[c.type];
  const { result: r } = c;
  const words = r && resultWords(r, CAMPAIGN.judge);
  return (
    <li class="lap-camp">
      <span class="lap-who">
        <Glyph name={TYPE_ICON[c.type]} size={22} />
        <span>
          <b>{name}</b>
          <small>{c.over ? `ended, cost ${fmt.dollars(c.spent)}` : `cost ${fmt.dollars(c.spent)} so far`}</small>
        </span>
      </span>
      {r && words ? (
        <>
          <Change label={`${name} jobs a min`} from={fmt.rate(r.jobs[0])} to={fmt.rate(r.jobs[1])} />
          <Change label="other jobs a min" from={fmt.rate(r.others[0])} to={fmt.rate(r.others[1])} />
          <Change label="profit a min" from={fmt.dollars(r.profit[0])} to={fmt.dollars(r.profit[1])} />
          <b class={words.tone}>{words.text}</b>
        </>
      ) : (
        <small class="lap-wide">There are no numbers from before it, so its result cannot be told.</small>
      )}
    </li>
  );
}

export function Results({ m }: { m: MarketSnap }): JSX.Element | null {
  const shown = m.campaigns.toReversed().slice(0, SHOWN);
  return shown.length === 0 ? null : (
    <div class="lap-run">
      <h3>
        What they really did <small>before the start → since, after all costs</small>
      </h3>
      <ul>
        {shown.map((c) => (
          <ResultRow key={c.id} c={c} />
        ))}
      </ul>
      <p class="lap-note">Other changes and luck count too: new parts, the town, the other campaign.</p>
    </div>
  );
}
