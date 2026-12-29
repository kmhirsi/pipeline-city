// What a campaign really brought: the shop in the minutes since it started against the minutes before it. It counts every other change of the same time
// too, and chance: a job more or less in a minute moves the profit more than many a campaign does. So a small difference says nothing, and the screen says so.

import { TYPE_IDS } from './clientTypes';
import { CAMPAIGN, MINUTE } from './config';
import type { CampaignSnap, ResultSnap } from './snapTypes';
import { profitOf } from './state';
import type { Campaign, ClientType, Measure, Row } from './types';

export const noMinutes = (pay: number): Measure => ({ minutes: 0, jobs: 0, others: 0, profit: 0, squares: 0, pay });

/** One more minute. */
function add(m: Measure, type: ClientType, row: Row): void {
  const jobs = row.done[TYPE_IDS.indexOf(type)] ?? 0;
  const profit = profitOf(row);
  m.minutes++;
  m.jobs += jobs;
  m.others += row.done.reduce((n, x) => n + x, -jobs);
  m.profit += profit;
  m.squares += profit ** 2;
}

/** The last minutes before a campaign for a type, or null when there are too few. */
export function minutesBefore(rows: readonly Row[], type: ClientType, pay: number): Measure | null {
  const last = rows.slice(-CAMPAIGN.before);
  const m = noMinutes(pay);
  for (const row of last) {
    add(m, type, row);
  }
  return last.length < CAMPAIGN.least ? null : m;
}

/** A finished minute goes into the result of each campaign that runs. */
export function measureCampaigns(campaigns: readonly Campaign[], row: Row, pay: number): void {
  for (const c of campaigns.filter((x) => !x.over)) {
    add(c.since, c.type, row);
    c.since.pay = pay;
  }
}

/** How far the mean profit of these minutes can be off by chance: its variance. */
const chance = (m: Measure): number => (m.squares / m.minutes - (m.profit / m.minutes) ** 2) / m.minutes;

/** The result so far; null without the minutes before it, or in its first minute. The profit before is at the pay of the level now. */
export function resultOf({ before, since }: Campaign): ResultSnap | null {
  if (!before || since.minutes === 0) {
    return null;
  }
  const raise = since.pay / before.pay;
  const [was, is] = [(before.profit / before.minutes) * raise, since.profit / since.minutes];
  const more = is - was;
  const luck = Math.sqrt(chance(before) * raise ** 2 + chance(since));
  const told = Math.abs(more) > luck ? 'clear' : 'close';
  return {
    minutes: since.minutes,
    jobs: [before.jobs / before.minutes, since.jobs / since.minutes],
    others: [before.others / before.minutes, since.others / since.minutes],
    profit: [was, is],
    total: more * since.minutes,
    told: since.minutes < CAMPAIGN.judge ? 'early' : told,
  };
}

/** A campaign as the laptop shows it. */
export const campaignSnap = (c: Campaign, tick: number): CampaignSnap => ({
  id: c.id,
  type: c.type,
  budget: c.budget,
  over: c.over,
  minutesLeft: c.over || c.end === null ? null : Math.max(0, (c.end - tick) / MINUTE),
  startedAgo: (tick - c.start) / MINUTE,
  spent: c.spent,
  result: resultOf(c),
});
