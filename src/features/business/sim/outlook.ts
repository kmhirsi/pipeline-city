// What the shop comes to with other clients: the time of the machines, the wait, the reputation, and from them the jobs and the pay. It starts
// from what the shop measured (`TypeState`: the machine time, the wait and the pay of a job) and finds the point where the clients that come, the wait
// that they cause and the reputation that brings them hold each other. Pure; ../BUSINESS.md "The forecast" says how true it is.

import { eachType, TYPE_IDS } from './clientTypes';
import { BOUNDS, LEDGER, MINUTE, PRICES } from './config';
import { clamp } from './market';
import type { Shop } from './trade';
import type { Ability, BusinessState, ClientType, PerType, PriceLevel } from './types';

/** Machines that serve the same types of client. */
export interface Group {
  machines: number;
  types: readonly ClientType[];
}

/** What the machines are to the clients, as the game knows it (`works.ts`). */
export interface Works {
  groups: readonly Group[];
  ability: Record<ClientType, Ability>;
  /** The ticks and the pay of a mean job of each type by the almanac, at a normal price. */
  usual: Record<ClientType, { ticks: number; pay: number }>;
  /** The reputation of a shop whose clients wait this long, and the wait that a job counts as that no machine can run. */
  repOf: (ticks: number) => number;
  giveUp: number;
}

/** A minute of the shop: its reputation, the jobs it delivers and their pay, the part of its time that a machine works, and the part of the requests that find no place. */
export interface Outlook {
  rep: number;
  done: PerType;
  income: PerType;
  busy: number;
  away: number;
}

/** What the line does when the machines get busier, and what the pay does when the wait gets longer: powers, measured on real runs (`forecast.long.test.ts`). */
const QUEUE = 0.5;
const PAY = 0.3;
const PAY_BOUNDS = [0.8, 1.1] as const;
/** How far the reputation of the shop can be from the one that its waits say. */
const FIT = [0.6, 1.4] as const;
/** The part of its time that a machine works at the most: a job comes in and goes out. */
const MOST = 0.97;
/** The part of the requests that find no place, from which on the machines have no time at all. */
const LOSSES = 0.05;

export const total = (xs: PerType): number => TYPE_IDS.reduce((n, t) => n + xs[t], 0);

/** The mean of a number over the requests. */
const mean = (by: PerType, of: (t: ClientType) => number): number =>
  TYPE_IDS.reduce((n, t) => n + by[t] * of(t), 0) / Math.max(1e-9, total(by));

/** The requests a minute that these weights bring at a reputation of 1. */
function requestsOf({ mix, flow }: Pick<Shop, 'mix' | 'flow'>, weights: PerType): PerType {
  const raw = eachType((t) => mix[t] * weights[t]);
  const [sum, usual] = [total(raw), total(mix)];
  const all = usual > 0 && sum > 0 ? (flow * clamp(sum / usual, BOUNDS.demand)) / sum : 0;
  return eachType((t) => raw[t] * all);
}

/** A mean of the types: one that no machine has done yet counts as the others. */
function known(s: BusinessState, of: 'ran' | 'paid'): PerType {
  const all = TYPE_IDS.filter((t) => s.types[t].jobs > 0);
  const usual = all.length > 0 ? all.reduce((n, t) => n + s.types[t][of], 0) / all.length : 1;
  return eachType((t) => (s.types[t].jobs > 0 ? s.types[t][of] : usual));
}

/** The machine minutes of a job of each type. */
export function minutesOf(s: BusinessState, { usual }: Pick<Works, 'usual'>): PerType {
  const { worked, ran } = s.pace;
  const shared = worked > 0 && ran > 0 ? worked / ran : 1;
  const times = known(s, 'ran');
  return eachType((t) => (usual[t].ticks * times[t] * shared) / MINUTE);
}

/** What a job of each type pays at a normal price, with the waits as they are. */
export function paysOf(s: BusinessState, { usual }: Pick<Works, 'usual'>): PerType {
  const parts = known(s, 'paid');
  return eachType((t) => usual[t].pay * parts[t]);
}

/** What a machine of a group has to do: the part of its time that its jobs ask for (it can be over 1), and the ticks that its jobs wait today, in the mean of them. */
interface Load {
  asks: number;
  long: number;
}

interface Shape {
  s: BusinessState;
  works: Works;
  minutes: PerType;
  /** The groups that serve each type, by their place, each with its part of the machines that do. */
  serves: Record<ClientType, readonly (readonly [group: number, part: number])[]>;
  /** The part of its time that a machine can work: less than `MOST` where clients already find no place. */
  most: number;
}

function servesOf({ groups }: Works, type: ClientType): [number, number][] {
  const mine = groups.flatMap((g, i) => (g.types.includes(type) ? [[i, g.machines] as const] : []));
  const all = mine.reduce((n, [, machines]) => n + machines, 0);
  return mine.map(([i, machines]) => [i, machines / all]);
}

/** The mean over the machines that serve a type. */
const over = ({ serves }: Shape, type: ClientType, of: (group: number) => number): number =>
  serves[type].reduce((n, [group, part]) => n + part * of(group), 0);

function loadsOf({ s, works, minutes, serves }: Shape, requests: PerType): Load[] {
  const sums = works.groups.map(() => ({ jobs: 0, asks: 0, waits: 0 }));
  for (const t of TYPE_IDS) {
    for (const [group, part] of serves[t]) {
      const { [group]: sum } = sums;
      if (sum) {
        const jobs = requests[t] * works.ability[t].can * part;
        sum.jobs += jobs;
        sum.asks += (jobs * minutes[t]) / (works.groups[group]?.machines ?? 1);
        sum.waits += jobs * s.types[t].wait;
      }
    }
  }
  return sums.map(({ jobs, asks, waits }) => ({ asks, long: jobs > 0 ? waits / jobs : 0 }));
}

/** How many times longer a job waits in line than it does now: more when the machine is busier, and more when more of its jobs are of a type that waits long. */
function stretch(most: number, now: Load | undefined, then: Load | undefined): number {
  if (!now || !then || now.long <= 0 || then.long <= 0) {
    return 1;
  }
  const free = (l: Load): number => 1 - Math.min(most, l.asks);
  return (free(now) / free(then)) ** QUEUE * (then.long / now.long);
}

/** The part of the requests of a type that the machines have time for. */
const servedOf = (shape: Shape, type: ClientType, loads: readonly Load[]): number =>
  over(shape, type, (i) => shape.most / Math.max(shape.most, loads[i]?.asks ?? 0));

/** How long the clients of each type wait, when the machines have these loads. */
function waitsOf(shape: Shape, now: readonly Load[], then: readonly Load[]): PerType {
  const { s, works, minutes, most } = shape;
  return eachType((t) => {
    const own = minutes[t] * MINUTE;
    const line = Math.max(0, (s.types[t].wait || works.giveUp / 3) - own);
    return Math.min(works.giveUp, own + line * over(shape, t, (i) => stretch(most, now[i], then[i])));
  });
}

/** The wait that the town counts: a job that no machine can run counts as one that was given up. */
const feltWait = ({ ability, giveUp }: Works, requests: PerType, waits: PerType): number =>
  mean(requests, (t) => ability[t].can * waits[t] + (1 - ability[t].can) * giveUp);

/** The part of the requests that found no place in the last minutes, of the types that the machines can do. */
function turnedAway(s: BusinessState, { ability }: Works): number {
  const at = TYPE_IDS.flatMap((t, i) => (ability[t].can > 0.9 ? [i] : []));
  const sum = (of: 'lost' | 'done'): number =>
    s.rows.slice(-LEDGER.now).reduce((n, r) => n + at.reduce((k, i) => k + (r[of][i] ?? 0), 0), 0);
  const lost = sum('lost');
  return lost / Math.max(1, lost + sum('done'));
}

function shapeOf(s: BusinessState, works: Works): Shape {
  const rows = s.rows.slice(-LEDGER.now);
  const busy = rows.reduce((n, r) => n + r.busy, 0) / Math.max(1, rows.length);
  // (the mean of machines with different work says nothing of the full one)
  const isFull = works.groups.length === 1 && turnedAway(s, works) > LOSSES;
  const most = isFull ? clamp(busy, [0.5, MOST]) : MOST;
  return { s, works, minutes: minutesOf(s, works), serves: eachType((t) => servesOf(works, t)), most };
}

/** The reputation at which the clients that it brings cause just the wait that gives it. */
function balance(repAt: (rep: number) => number): number {
  let [low, high] = [0.1, 5];
  for (let i = 0; i < 16; i++) {
    const rep = (low + high) / 2;
    if (repAt(rep) > rep) {
      low = rep;
    } else {
      high = rep;
    }
  }
  return (low + high) / 2;
}

/** What the shop comes to with other weights in the market, and with these prices (`Outlook`). */
export type Teller = (weights: PerType, price: (type: ClientType) => PriceLevel) => Outlook;

/** `weights`: the market's now, under which the shop measured its waits. */
export function tellerOf(s: BusinessState, shop: Shop, at: { works: Works; weights: PerType }): Teller {
  const { works } = at;
  const shape = shapeOf(s, works);
  const loadsAt = (one: PerType, rep: number): Load[] =>
    loadsOf(
      shape,
      eachType((t) => one[t] * rep),
    );
  const pays = paysOf(s, works);
  const seen = requestsOf(shop, at.weights);
  const waited = works.repOf(feltWait(works, seen, waitsOf(shape, [], [])));
  // (the wait moves with each job and the reputation follows slowly: the truth of now is between the two)
  const fit = clamp(Math.sqrt(s.rep / waited), FIT);
  const repOf = (wait: number): number => fit * works.repOf(wait);
  const now = loadsAt(seen, fit * waited);
  return (weights, price) => {
    const one = requestsOf(shop, weights);
    const waitsAt = (r: number): PerType => waitsOf(shape, now, loadsAt(one, r));
    const rep = balance((r) => repOf(feltWait(works, one, waitsAt(r))));
    const loads = loadsAt(one, rep);
    const waits = waitsOf(shape, now, loads);
    const served = eachType((t) => servedOf(shape, t, loads));
    const done = eachType((t) => one[t] * rep * works.ability[t].can * served[t]);
    const payOf = (t: ClientType): number => {
      const { wait } = s.types[t];
      return pays[t] * PRICES[price(t)].pay * (wait > 0 ? clamp((wait / waits[t]) ** PAY, PAY_BOUNDS) : 1);
    };
    const machines = works.groups.reduce((n, g) => n + g.machines, 0);
    return {
      rep,
      done,
      income: eachType((t) => done[t] * payOf(t)),
      busy:
        loads.reduce((n, l, i) => n + Math.min(shape.most, l.asks) * (works.groups[i]?.machines ?? 1), 0) /
        Math.max(1, machines),
      away: 1 - mean(one, (t) => served[t]),
    };
  };
}
