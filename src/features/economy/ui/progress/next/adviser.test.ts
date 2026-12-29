import { describe, expect, it } from 'vitest';
import { dev, key, snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { alertOf } from '@/features/board/sim/alerts/words';
import { active, contracts, held, job, orders } from '@/features/economy/ui/progress/deals.testdata';
import type { Snapshot } from '@/worker/protocol';
import { classOf, ranked } from './advice';
import type * as advice from './advice';
import { adviceFor } from './adviser';
import { NOTHING, settle } from './steady';

/** A PC on a board that carries the next processor, with nothing in Parts. */
const bare = (o: Partial<Snapshot> = {}): Snapshot =>
  snap({
    inventory: [],
    boardTier: 2,
    caseTier: 1,
    devices: [dev({ id: 'c', kind: 'cpu', spec: 'cpu0', slot: 'cpu0' })],
    slots: [{ id: 'cpu0', type: 'cpu', deviceId: 'c' }],
    ...o,
  });
const alert = (id: string, level: 'bad' | 'warn') =>
  alertOf({ id, level, title: `Title of ${id}`, text: 'Why.', fix: `Fix ${id}.` });
const ask = (o: Partial<advice.Ask> = {}): advice.Advice | undefined =>
  adviceFor({ s: bare(), machines: [machineAccount()], view: 1, alerts: [], ...o })[0];

/** Jobs come over the network, one waits at the door, and running takes the longest. */
const online = (o: Partial<Snapshot> = {}): Snapshot => {
  const s = bare({ jobLog: [job({ start: 1, ran: 2 })], ...o });
  return { ...s, net: { ...s.net, state: 'link-up', reason: null, offers: [key({ stage: 'offer' })] } };
};
type Offer = Snapshot['purchases'][number];
const cpu = (price: number, o: Partial<Offer> = {}): Offer => ({
  id: 'cpu1',
  name: 'Tiny-S',
  kind: 'cpu',
  price,
  affordable: true,
  ...o,
});
const pc2 = (o: Partial<Offer> = {}): Offer => ({
  id: 'pc2',
  name: 'New PC',
  kind: 'pc',
  price: 65_000,
  affordable: false,
  ...o,
});
const offered = (money: number, ...purchases: Offer[]): advice.Advice | undefined =>
  ask({ s: online({ purchases, money }) });
const split = { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [2] };
const idle = { client: 'everyday', from: 1, to: 2, jobs: 2, ticks: 1560 } as const;
const router = { id: 'router1', name: 'R', mbps: 100, clients: 4, visual: '' };
/** The advice while a machine holds this contract, and while an order has so many jobs done. */
const of = (o: Parameters<typeof held>[0], m = machineAccount()): advice.Advice | undefined => {
  const all = contracts({ active: [held(o)] });
  return ask({ s: bare({ contracts: all }), machines: [m] });
};
const order = (done: number): advice.Advice | undefined => {
  const all = orders({ active: active({ done }) });
  return ask({ s: bare({ orders: all }) });
};

describe('the adviser', () => {
  it('is silent while no job waits and nothing is wrong: the level is the goal', () => {
    expect(ask()).toBeUndefined();
  });

  it('gives what stops the machine, then what slows it down', () => {
    const slow = alert('key-ignored', 'warn'),
      bad = alert('strange', 'bad');
    expect(ask({ alerts: [slow, bad] })).toMatchObject({ head: 'Title of strange', fix: { label: 'Show me' } });
    expect(ask({ alerts: [slow] })).toMatchObject({ weight: 'slow', fix: { label: 'Restart it' } });
    expect(ask({ alerts: [alert('used-part', 'warn')] })).toBeUndefined();
  });

  it('shares the work with the machine that has time, for nothing, and names no faster processor beside it', () => {
    const s = online({ purchases: [cpu(60)], money: 100, sharing: { mode: 'hand', split, idle } }),
      all = adviceFor({
        s: { ...s, net: { ...s.net, router } },
        machines: [machineAccount(), machineAccount({ id: 2 })],
        view: 1,
        alerts: [],
      });
    expect(all[0]).toMatchObject({
      head: 'Jobs wait at PC 1, and PC 2 has time',
      why: '2 jobs wait, the first for 26 minutes. PC 2 can do them.',
      fix: {
        label: 'Share the jobs',
        act: { send: [{ type: 'setSharing', on: true }] },
        undo: [{ type: 'setSharing', on: false }],
      },
    });
    expect(all[0]?.fix).not.toHaveProperty('price');
    expect(all.filter((a) => a.fix?.price !== undefined)).toStrictEqual([]);
  });

  it('puts a machine to work again that the player emptied, and gives it no job before that', () => {
    const s = online({ sharing: { mode: 'hand', split, idle: null }, reputationReason: 'waiting' }),
      emptied = (left: number, powered = true): advice.Advice[] =>
        adviceFor({
          s,
          machines: [machineAccount(), machineAccount({ id: 2, powered, drain: { left } })],
          view: 1,
          alerts: [],
        });
    expect(emptied(0).find((x) => x.id === 'drained:2')).toMatchObject({
      head: 'PC 2 is empty and takes no clients',
      fix: { act: { send: [{ type: 'setDrain', machine: 2, on: false }] } },
    });
    for (const list of [emptied(0), emptied(3), emptied(0, false)]) {
      expect(list.map((x) => x.id)).not.toContain('share');
    }
    expect([...emptied(3), ...emptied(0, false)].map((x) => x.id)).not.toContain('drained:2');
  });

  it('names a contract at risk and an order that is behind, and leads to them; a contract that moves is silent', () => {
    const off = machineAccount({ id: 2, powered: false, offline: 'off' });
    expect(of({})).toBeUndefined();
    expect(of({ late: true, missed: 1 })).toMatchObject({
      id: 'data-risk:4',
      why: 'Each miss costs $5. A faster or calmer drive helps.',
      fix: { act: { go: { to: 'contracts' } } },
    });
    expect(of({ missed: 4 })?.why).toContain('It would cost $40');
    const move = { machine: 2, on: 'PC 2', drive: 'NVMe', done: 0.5, left: 18, wait: null };
    expect(of({ missed: 4, move })).toBeUndefined();
    expect(of({ missed: 4, machine: 2 }, off)).toMatchObject({
      id: 'off:2',
      why: 'It misses the reads of 1 client. Their data is safe.',
    });
    expect(order(1)?.head).toBe('The order of Acme Archives is behind');
    expect(order(2)).toBeUndefined();
  });

  it('starts a machine that is off, and places the PC or the rack that stands nowhere', () => {
    const s = online(),
      off = machineAccount({ id: 2, powered: false }),
      rack = { id: 'half', kind: 'half', place: null, units: 9, depth: 400, gear: [] } as const;
    expect(ask({ s, machines: [machineAccount(), off] })?.fix?.act).toStrictEqual({
      send: [{ type: 'powerButton', machine: 2 }],
    });
    expect(ask({ s, machines: [machineAccount(), { ...off, place: null }] })).toMatchObject({
      head: 'PC 2 has no place yet',
      fix: { act: { go: { to: 'place', thing: { machine: 2 } } } },
    });
    expect(ask({ s, machines: [machineAccount(), { ...off, cannot: 'no processor' }] })?.fix?.act).toStrictEqual({
      go: { to: 'machine', id: 2 },
    });
    expect(ask({ s: { ...s, site: { ...s.site, racks: [{ ...rack, gear: [] }] } } })).toMatchObject({
      fix: { act: { go: { to: 'place', thing: { rack: 'half' } } } },
    });
  });

  it('names a part only when the player can have it now', () => {
    expect(offered(100, cpu(60))).toMatchObject({ head: 'Jobs wait. The processor is the limit', fix: { price: 60 } });
    expect(offered(120, cpu(300, { affordable: false }))).toBeUndefined();
    expect(offered(400, cpu(300, { locked: { level: 8, name: 'Tech' } }))).toBeUndefined();
  });

  it('gives the project once it is paid, and before that a small part: it earns the money, and never takes it from a paid project', () => {
    expect(offered(9000, pc2())).toBeUndefined();
    expect(offered(9000, pc2(), cpu(2000))?.fix?.price).toBe(2000);
    expect(offered(40_000, pc2(), cpu(30_000))).toBeUndefined();
    expect(offered(70_000, pc2({ affordable: true }), cpu(2000))?.fix?.price).toBe(2000);
    expect(offered(66_000, pc2({ affordable: true }), cpu(2000))).toMatchObject({
      head: 'You can buy one more PC',
      fix: { price: 65_000, act: { go: { to: 'whole', id: 'pc2' } } },
    });
  });

  it('puts a higher price on the work that is too much, only when it brings no less money', () => {
    const type = {
        id: 'web',
        here: true,
        price: 'normal',
        requests: 4,
        lost: 2,
        atPrice: [5, 4, 1.8],
      } as const,
      at = (atPrice: number[], busy = 1): advice.Advice | undefined => {
        const s = bare(),
          business = { accounts: { busy }, market: { types: [{ ...type, atPrice }], campaigns: [], budgets: [1] } };
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the rule reads these fields alone
        return ask({ s: { ...s, business: business as unknown as NonNullable<Snapshot['business']> } });
      };
    expect(at([5, 4, 1.8])?.fix?.act).toStrictEqual({ send: [{ type: 'setPrice', client: 'web', price: 'premium' }] });
    expect(at([5, 4, 0.5])).toBeUndefined();
    expect(at([5, 4, 1.8], 0.5)).toBeUndefined();
  });
});

/** A piece of advice. */
const say = (id: string, o: Partial<advice.Advice> = {}): advice.Advice => ({
  id,
  weight: 'slow',
  cost: 0.5,
  machine: null,
  head: id,
  why: '',
  fix: { label: id, act: { send: [] } },
  ...o,
});

describe('the order', () => {
  it('is what stops, then what is free, then what costs money, then what must wait, and the dearest problem first', () => {
    const paid = say('paid', { cost: 0.9, fix: { label: '', price: 5, act: { send: [] } } }),
      list = [
        say('wait', { cost: 1, fix: null }),
        paid,
        say('cheap', { cost: 0.1 }),
        say('dear'),
        say('stop', { weight: 'stopped' }),
      ];
    expect(ranked(list).map((a) => a.id)).toStrictEqual(['stop', 'dear', 'cheap', 'paid', 'wait']);
    expect(classOf(paid)).toBeGreaterThan(classOf(say('free')));
  });
});

/** What shows after each of these readings. */
const run = (...readings: advice.Advice[][]) => {
  let now = NOTHING;
  return readings.map((list) => {
    now = settle(now, list, '');
    return now.list.map((x) => x.id).join(' ');
  });
};

describe('the line stands still', () => {
  const a = say('a'),
    b = say('b', { cost: 0.9 });

  it('a new problem stands for some readings before it shows, and one that comes and goes does not flicker', () => {
    expect(run([a], [a], [], [a], [a], [], [a], [a], [], [a])).toStrictEqual([
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'a',
      'a',
      'a',
    ]);
    expect(run([a], [], [], [], [], [], [], [a]).join('')).toBe('');
  });

  it('the first line keeps its place beside one of its kind, whatever costs more at the moment', () => {
    const six = Array.from({ length: 6 }, () => [a]),
      both = Array.from({ length: 8 }, () => [b, a]);
    expect(run(...six, ...both).at(-1)).toBe('a b');
  });

  it('trouble, and a thing that the player did, count at once', () => {
    expect(settle(NOTHING, [say('s', { weight: 'stopped' })], '').list).toHaveLength(1);
    const shown = settle(NOTHING, [a], 'bought');
    expect(shown.list).toHaveLength(1);
    expect(settle(shown, [], 'fitted').list).toHaveLength(0);
  });
});
