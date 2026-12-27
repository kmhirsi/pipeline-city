// The laptop's Market screen: the news, the town's requests by type of client, and who has them.

import type { JSX } from 'preact';
import { CLIENT_TYPES, RIVALS } from '../sim/clientTypes';
import { UNLOCK } from '../sim/config';
import type { MarketSnap, NewsSnap, TypeSnap } from '../sim/snapTypes';
import { needs } from './facts';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { laptopType, showApp } from './laptopState';
import { Bar, Glyph } from './parts';

const NEWS_SHOWN = 3;

function newsText(n: NewsSnap): string {
  if (n.change === null) {
    return n.text;
  }
  return `${n.text}: ${fmt.percent(Math.abs(n.change))} ${n.up ? 'more' : 'fewer'} ${CLIENT_TYPES[n.type].name} requests`;
}

/** Demand goes up or down; a rival's move has the market's own icon. */
function newsIcon(n: NewsSnap): 'up' | 'down' | 'market' {
  if (n.change === null) {
    return 'market';
  }
  return n.up ? 'up' : 'down';
}

function News({ news }: { news: NewsSnap[] }): JSX.Element {
  // What comes next first, then what has just come true.
  const shown = [...news.filter((n) => n.inMinutes > 0), ...news.filter((n) => n.inMinutes <= 0).toReversed()];
  return (
    <ul class="lap-news" aria-label="News">
      {shown.slice(0, NEWS_SHOWN).map((n) => (
        <li key={n.id}>
          <Glyph name={newsIcon(n)} />
          <span>{newsText(n)}</span>
          <small>{n.inMinutes > 0 ? `in ${fmt.minutes(n.inMinutes)}` : `${fmt.minutes(-n.inMinutes)} ago`}</small>
        </li>
      ))}
    </ul>
  );
}

function trendOf(t: TypeSnap, news: NewsSnap[]): { icon: 'up' | 'down' | 'flat'; text: string } {
  if (t.trend !== 0) {
    return t.trend > 0 ? { icon: 'up', text: 'rising' } : { icon: 'down', text: 'falling' };
  }
  const next = news.find((n) => n.type === t.id && n.change !== null && n.inMinutes > 0);
  if (next) {
    return next.up ? { icon: 'up', text: 'up soon' } : { icon: 'down', text: 'down soon' };
  }
  return { icon: 'flat', text: 'steady' };
}

interface Holder {
  id: string;
  name: string;
  share: number;
  why: string;
}

/** Everyone who has a part of a type's clients, the largest first. */
function holders(t: TypeSnap): Holder[] {
  return [
    { id: 'you', name: 'You', share: t.share, why: `reputation ${Math.round(t.rep)} of 100` },
    ...t.rivals.map((r) => ({ id: r.id, name: RIVALS[r.id].name, share: r.share, why: RIVALS[r.id].why })),
  ].toSorted((a, b) => b.share - a.share);
}

function underName(t: TypeSnap): string {
  if (!t.reached) {
    return `from Level ${t.level}`;
  }
  if (!t.here) {
    return t.id === 'web' ? 'needs an internet plan' : 'none come now';
  }
  const [first] = holders(t);
  if (t.rivals.length === 0 || !first) {
    return `${fmt.rate(t.requests)} a min come to you`;
  }
  return first.id === 'you' ? 'you lead' : `${first.name} leads`;
}

function TypeRow({ t, news }: { t: TypeSnap; news: NewsSnap[] }): JSX.Element {
  const trend = trendOf(t, news);
  return (
    <button
      type="button"
      class={`lap-row ${t.here ? '' : 'off'}`}
      data-cue="ui_click"
      aria-pressed={laptopType.value === t.id}
      onClick={() => {
        laptopType.value = t.id;
      }}
    >
      <span class="lap-who">
        <Glyph name={TYPE_ICON[t.id]} size={22} />
        <span>
          <b>{CLIENT_TYPES[t.id].name}</b>
          <small>{underName(t)}</small>
        </span>
      </span>
      {t.here ? (
        <>
          <span>
            <b>{fmt.rate(t.town)}</b>
            <small class="lap-trend">
              <Glyph name={trend.icon} size={13} />
              {trend.text}
            </small>
          </span>
          <span>
            <b>{t.pay === null ? '?' : fmt.dollars(t.pay)}</b>
            <small>{t.pay === null ? 'no job yet' : 'a job'}</small>
          </span>
          <span>
            <b>{fmt.percent(t.share)}</b>
            <Bar part={t.share} />
          </span>
        </>
      ) : (
        <small class="lap-wide">These clients want {CLIENT_TYPES[t.id].wants}.</small>
      )}
    </button>
  );
}

/** What the PC does with this type of work, as a fact. */
function ability(t: TypeSnap): string {
  if (t.can <= 0) {
    return `Your PC cannot do this work: it needs ${needs(t)}.`;
  }
  const time =
    t.jobMinutes === null
      ? 'No job of this type is done yet.'
      : `A job takes ${fmt.rate(t.jobMinutes)} min of your PC.`;
  const crash = t.failed >= 0.05 ? ` ${fmt.rate(t.failed)} a minute crash: they pay nothing and cost reputation.` : '';
  return `${time}${t.can < 1 ? ` ${fmt.percent(1 - t.can)} of the work needs ${needs(t)}.` : ''}${crash}`;
}

function Who({ t, rivals }: { t: TypeSnap; rivals: boolean }): JSX.Element {
  if (!rivals) {
    return (
      <p>
        You have {fmt.percent(t.share)} of these clients, with a reputation of {Math.round(t.rep)} of 100. You see your
        rivals from Level {UNLOCK.rivals}.
      </p>
    );
  }
  return (
    <ul class="lap-holders">
      {holders(t).map((h) => (
        <li key={h.id} class={h.id === 'you' ? 'you' : ''}>
          <span>
            <b>{h.name}</b> {h.why}
          </span>
          <b>{fmt.percent(h.share)}</b>
          <Bar part={h.share} kind={h.id === 'you' ? '' : 'mute'} />
        </li>
      ))}
    </ul>
  );
}

function Detail({ t, rivals }: { t: TypeSnap; rivals: boolean }): JSX.Element {
  const { name, wants } = CLIENT_TYPES[t.id];
  return (
    <section class="lap-det" aria-label={name}>
      <div class="lap-title">{name}</div>
      <p>
        They want {wants}. {t.here && ability(t)}
      </p>
      {t.here && (
        <>
          <h3>Who has these clients, and why?</h3>
          <Who t={t} rivals={rivals} />
          <button
            type="button"
            class="k-btn"
            data-cue="ui_click"
            onClick={() => {
              showApp('marketing');
            }}
          >
            <Glyph name="marketing" />
            Open {name} in Marketing
          </button>
        </>
      )}
    </section>
  );
}

export function Market({ m }: { m: MarketSnap }): JSX.Element {
  const chosen = m.types.find((t) => t.id === laptopType.value) ?? m.types[0];
  return (
    <>
      <News news={m.news} />
      <div class="lap-mt">
        <section class="lap-list" aria-label="Types of client">
          <div class="lap-hd" aria-hidden="true">
            <span>Clients</span>
            <span>Requests a min</span>
            <span>Pay</span>
            <span>Your share</span>
          </div>
          {m.types.map((t) => (
            <TypeRow key={t.id} t={t} news={m.news} />
          ))}
        </section>
        {chosen && <Detail t={chosen} rivals={m.rivals} />}
      </div>
    </>
  );
}
