// What the campaign on the marketing screen should bring: its figures, the PC's time for it, and the button that starts it.

import type { JSX } from 'preact';
import { promote } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import { CAMPAIGN } from '../sim/config';
import type { CampaignPick, Forecast, MarketSnap, TypeSnap } from '../sim/snapTypes';
import { verdict } from './facts';
import * as fmt from './format';

function Figure({ value, label, tone = '' }: { value: string; label: string; tone?: string }): JSX.Element {
  return (
    <div>
      <div class={`lap-big ${tone}`}>{value}</div>
      <div class="lap-sub">{label}</div>
    </div>
  );
}

/** The new requests against the PC's free time, as one bar with a mark. */
function Meter({ f }: { f: Forecast }): JSX.Element | null {
  if (f.room === null) {
    return null;
  }
  const top = Math.max(f.adds, f.room, 0.05) * 1.1;
  return (
    <div>
      <div
        class="lap-meter"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a bar drawn with CSS, not a picture file
        role="img"
        aria-label={`${fmt.rate(f.adds)} new requests a minute, and time for ${fmt.rate(f.room)}`}
      >
        <i class="in" style={fmt.width(f.served / top)} />
        <i class="over" style={{ ...fmt.width((f.adds - f.served) / top), left: fmt.width(f.served / top).width }} />
        <i class="lim" style={{ left: fmt.width(f.room / top).width }} />
      </div>
      <div class="lap-keys">
        <span>
          <i class="in" />
          <b>{fmt.rate(f.served)}</b> done
        </span>
        {f.adds - f.served >= 0.005 && (
          <span>
            <i class="over" />
            <b>{fmt.rate(f.adds - f.served)}</b> not done
          </span>
        )}
        <span>
          <i class="lim" />
          PC has time for <b>{fmt.rate(f.room)}</b>
        </span>
      </div>
    </div>
  );
}

/** What the start button says and whether it works: a change or an extension for a campaign that runs, a warning for work the PC cannot do. */
function startLabel(m: MarketSnap, t: TypeSnap, f: Forecast): { text: string; off: boolean; risk: boolean } {
  const running = m.campaigns.filter((c) => !c.over);
  const own = running.find((c) => c.type === t.id);
  const risk = f.verdict === 'cannot';
  if (own) {
    const text = own.budget === f.budget ? 'Start its time again' : `Change to ${fmt.dollars(f.budget)} a minute`;
    return { text, off: false, risk };
  }
  if (running.length >= CAMPAIGN.atOnce) {
    return { text: 'Two campaigns run: stop one first', off: true, risk: false };
  }
  return { text: `${risk ? 'Start anyway' : 'Start'} for ${fmt.dollars(f.budget)} a minute`, off: !t.here, risk };
}

export function Result({
  m,
  t,
  f,
  pick,
}: {
  m: MarketSnap;
  t: TypeSnap;
  f: Forecast;
  pick: CampaignPick;
}): JSX.Element {
  const v = verdict(t, f);
  const start = startLabel(m, t, f);
  const net = f.income === null ? null : f.income - f.cost;
  return (
    <section class="lap-res" aria-label="What it should bring">
      <h3>
        What this campaign should bring{' '}
        <small>
          {CLIENT_TYPES[t.id].name}, {CAMPAIGN.lengths[pick.length]} min
        </small>
      </h3>
      <div class="lap-figs">
        <Figure value={fmt.moreRate(f.adds)} label="requests a minute" />
        <Figure value={fmt.short(f.cost)} label="cost in total" />
        <Figure
          value={net === null ? '?' : fmt.shortGain(net)}
          label="profit after its cost"
          tone={net !== null && net < 0 ? 'bad' : ''}
        />
      </div>
      <div class={`lap-verdict ${v.tone}`}>
        <b>{v.head}</b>
        <p>{v.text}</p>
      </div>
      <Meter f={f} />
      <button
        type="button"
        class={`k-btn ${start.risk ? 'risk' : 'primary'}`}
        data-cue="ui_click"
        disabled={start.off}
        onClick={() => {
          promote(t.id, pick.budget, pick.length);
        }}
      >
        {start.text}
      </button>
    </section>
  );
}
