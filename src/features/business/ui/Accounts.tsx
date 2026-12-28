// The laptop's Accounts screen: the profit now and over the last hour, where the money comes from and goes, and what the last parts earned back.

import type { JSX } from 'preact';
import { CLIENT_TYPES, SHOWN_TYPES, TYPE_IDS } from '../sim/clientTypes';
import type { AccountsSnap, BusinessSnap, PurchaseSnap } from '../sim/snapTypes';
import { costOf } from './facts';
import * as fmt from './format';
import { Bar } from './parts';
import { ProfitChart } from './ProfitChart';

const SHOWN = 3;

/** Nothing in the first hour: there is no hour ago yet. */
function change(a: AccountsSnap): string | null {
  if (a.profit === null) {
    return 'counted a minute at a time';
  }
  if (a.before === null) {
    return null;
  }
  const d = a.profit - a.before;
  if (Math.abs(d) < Math.max(1, Math.abs(a.before) * 0.02)) {
    return 'the same as an hour ago';
  }
  return `${fmt.dollars(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than an hour ago`;
}

function Hero({ a }: { a: AccountsSnap }): JSX.Element {
  const line = change(a);
  return (
    <section class="lap-hero">
      <h3>
        Profit a minute <small>last 10 min</small>
      </h3>
      <div class={`lap-huge ${(a.profit ?? 0) < 0 ? 'bad' : ''}`}>
        {a.profit === null ? '…' : fmt.dollars(a.profit)}
      </div>
      {line !== null && <p>{line}</p>}
      <p>
        Parts, last hour: <b>{fmt.dollars(a.parts)}</b>
        <small>not in the profit</small>
      </p>
    </section>
  );
}

/** The rows that are not zero, the biggest first. */
function Rows(props: { rows: [string, number][]; top: number; kind: 'mute' | ''; none: string }): JSX.Element {
  const { top, kind, none } = props;
  const rows = props.rows.filter(([, v]) => v > 0);
  return rows.length === 0 ? (
    <p class="lap-none">{none}</p>
  ) : (
    <ul class="lap-bars">
      {rows
        .toSorted((x, y) => y[1] - x[1])
        .map(([name, v]) => (
          <li key={name}>
            <span>{name}</span>
            <Bar part={v / top} kind={kind} />
            <b>{v > 0 && v < 0.005 ? '<$0.01' : fmt.dollars(v)}</b>
          </li>
        ))}
    </ul>
  );
}

function part(p: PurchaseSnap): { state: string; tone: string; text: string } {
  if (p.paid) {
    return { state: 'Paid back', tone: 'ok', text: `cost ${fmt.dollars(p.price)}` };
  }
  if (p.gain === null) {
    return {
      state: 'Too early',
      tone: '',
      text: `cost ${fmt.dollars(p.price)}, bought ${fmt.minutes(p.minutesAgo)} ago`,
    };
  }
  if (p.gain * 600 < p.price - p.earned) {
    return { state: 'Not yet', tone: '', text: `cost ${fmt.dollars(p.price)}, no clear gain in profit so far` };
  }
  return {
    state: `${fmt.minutes((p.price - p.earned) / p.gain)} left`,
    tone: '',
    text: `${fmt.dollars(p.earned)} of ${fmt.dollars(p.price)} earned back`,
  };
}

const nameOf = ({ names }: PurchaseSnap): string =>
  names.length < 2 ? (names[0] ?? '') : `${names[0] ?? ''} and ${names.length - 1} more`;

function Payback({ purchases }: { purchases: PurchaseSnap[] }): JSX.Element {
  return (
    <section>
      <h3>Has it paid for itself?</h3>
      {purchases.length === 0 && <p class="lap-none">No part bought since the accounts opened.</p>}
      <ul class="lap-parts">
        {purchases.slice(0, SHOWN).map((p) => {
          const { state, tone, text } = part(p);
          return (
            <li key={`${p.names.join('+')}${p.price}`} title={p.names.join(', ')}>
              <span>{nameOf(p)}</span>
              <b class={tone}>{state}</b>
              <Bar part={p.paid ? 1 : p.earned / p.price} />
              <small>{text}</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Accounts({ b }: { b: BusinessSnap }): JSX.Element {
  const a = b.accounts;
  const income = SHOWN_TYPES.map((t): [string, number] => [CLIENT_TYPES[t].name, a.income[TYPE_IDS.indexOf(t)] ?? 0]);
  const costs: [string, number][] = [
    ['Marketing', a.costs.marketing],
    ['Internet', a.costs.internet],
    ['Power', a.costs.power],
  ];
  const top = Math.max(1, ...income.map(([, v]) => v), ...costs.map(([, v]) => v));
  return (
    <div class="lap-ac">
      <div class="lap-a1">
        <Hero a={a} />
        {a.history.length < 2 ? (
          <p class="lap-none lap-chart">The chart starts after two full minutes.</p>
        ) : (
          <ProfitChart history={a.history} campaigns={b.market?.campaigns ?? []} />
        )}
      </div>
      <div class="lap-a2">
        <section>
          <h3>Income a minute: {fmt.dollars(income.reduce((n, [, v]) => n + v, 0))}</h3>
          <Rows rows={income} top={top} kind="" none="No job was paid in the last minutes." />
        </section>
        <section>
          <h3>Costs a minute: {fmt.dollars(costOf(a))}</h3>
          <Rows rows={costs} top={top} kind="mute" none="Nothing to pay now." />
        </section>
        <Payback purchases={a.purchases} />
      </div>
    </div>
  );
}
