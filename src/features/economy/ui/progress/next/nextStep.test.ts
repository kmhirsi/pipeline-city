import { describe, expect, it } from 'vitest';
import { dev, key, snap, STARTER_CRATE } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { alertOf } from '@/features/board/sim/alerts/words';
import { job } from '@/features/economy/ui/progress/deals.testdata';
import type { Snapshot } from '@/worker/protocol';
import { nextStep } from './nextStep';
import type * as steps from './nextStep';
import { NOTHING, settle } from './nextNow';

const alert = (id: string, level: 'bad' | 'warn') =>
  alertOf({ id, level, title: `Title of ${id}`, text: 'Why.', fix: `Fix ${id}.` });
const ask = (o: Partial<steps.Ask> = {}): steps.NextStep | null =>
  nextStep({ s: snap(), machines: [machineAccount()], alerts: [], shelf: undefined, ...o });

/** Jobs come over the network, one waits at the door, and running takes the longest. */
const online = (o: Partial<Snapshot> = {}): Snapshot => {
  const s = snap({
    jobLog: [job({ start: 1, ran: 2 })],
    inventory: [],
    devices: [dev({ id: 'c', kind: 'cpu', spec: 'cpu0', slot: 'cpu0' })],
    slots: [{ id: 'cpu0', type: 'cpu', deviceId: 'c' }],
    ...o,
  });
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
/** The step with these offers in the shop. */
const offered = (money: number, ...purchases: Offer[]): steps.NextStep | null =>
  ask({ s: online({ purchases, money }) });

describe('the next step', () => {
  it('is nothing while no job waits and nothing is wrong: the level is the goal', () => {
    expect(ask()).toBeNull();
  });

  it('is the fix of what stops the machine, then of what slows it down', () => {
    const slow = alert('hot-throttle', 'warn'),
      bad = alert('no-ram', 'bad');
    expect(ask({ alerts: [slow, bad] })).toMatchObject({ need: 'Fix no-ram', why: 'Title of no-ram', urgent: true });
    expect(ask({ alerts: [slow] })).toMatchObject({ need: 'Fix hot-throttle', go: { to: 'alert', alert: slow } });
    expect(ask({ alerts: [alert('used-part', 'warn')] })).toBeNull();
    const board = alertOf({ id: 'vrm-overload', level: 'warn', title: 'Board overloaded', text: 'Why.', fix: '' });
    expect(ask({ alerts: [board] })).toMatchObject({
      need: 'Fit a better board, or lower the CPU clock',
      why: 'Board overloaded',
    });
  });

  it('is the bought part that waits on the shelf, before a new one', () => {
    const [shelf] = STARTER_CRATE;
    expect(ask({ s: online(), shelf })).toMatchObject({ why: 'it waits in Parts', go: { to: 'parts' } });
  });

  it('is the PC or the rack that stands nowhere, before a part: it earns nothing in Parts', () => {
    const [shelf] = STARTER_CRATE,
      s = online(),
      rack = { id: 'half', kind: 'half', place: null, units: 9, depth: 400, gear: [] } as const,
      machines = [machineAccount(), machineAccount({ id: 2, name: 'PC 2', place: null })];
    expect(ask({ s, shelf, machines })).toMatchObject({
      need: 'Put PC 2 in the room',
      why: 'it waits in Parts',
      go: { to: 'place', thing: { machine: 2 } },
    });
    expect(ask({ s: { ...s, site: { ...s.site, racks: [{ ...rack, gear: [] }] } } })).toMatchObject({
      need: 'Put the half rack in the room',
      go: { to: 'place', thing: { rack: 'half' } },
    });
  });

  it('says what the limit is, and what to do about it: buy, save, or wait for the level', () => {
    expect(offered(100, cpu(60))).toMatchObject({ need: 'Get a faster CPU', why: 'your CPU is the limit' });
    const poor = offered(120, cpu(300, { affordable: false }));
    expect(poor).toMatchObject({ need: 'Save for a faster CPU', go: { to: 'shop', part: 'cpu1' } });
    expect(poor?.why).toContain('$120 of $300');
    const locked = offered(100, cpu(300, { locked: { level: 8, name: 'Tech' } }));
    expect(locked).toMatchObject({ need: 'A faster CPU comes at level 8', go: { to: 'level', level: 8 } });
  });

  it('is the project the player saves for, but a small part comes first: it earns the money', () => {
    expect(offered(9000, pc2())).toMatchObject({ need: 'Save for one more PC', go: { to: 'shop', part: 'pc2' } });
    expect(offered(9000, pc2(), cpu(2000))?.need).toBe('Get a faster CPU');
    expect(offered(9000, pc2(), cpu(30_000))?.need).toBe('Save for one more PC');
    expect(offered(70_000, pc2({ affordable: true }), cpu(2000))?.need).toBe('You can buy one more PC');
  });
});

/** A piece of advice. */
const step = (id: string, urgent?: true): steps.NextStep => ({
  id,
  need: id,
  why: '',
  go: { to: 'parts' },
  ...(urgent ? { urgent } : {}),
});
const at = (tick: number, deeds = '') => ({ tick, deeds });

describe('the line stands still', () => {
  const first = { ...NOTHING, step: step('a') };

  it('new advice stands for 15 ticks before it shows; the same advice keeps its numbers up to date', () => {
    const waits = settle(first, step('b'), at(100));
    expect(waits.step?.id).toBe('a');
    expect(settle(waits, step('b'), at(114)).step?.id).toBe('a');
    expect(settle(waits, step('b'), at(115)).step?.id).toBe('b');
    expect(settle(waits, step('c'), at(115)).step?.id).toBe('a');
    expect(settle(waits, { ...step('a'), why: 'new' }, at(101))).toMatchObject({ step: { why: 'new' }, wait: null });
  });

  it('trouble, a thing that the player did and another game change it at once', () => {
    expect(settle(first, step('b', true), at(100)).step?.id).toBe('b');
    expect(settle(first, step('b'), at(100, 'bought')).step?.id).toBe('b');
    const waits = settle(first, step('b'), at(100));
    expect(settle(waits, step('b'), at(3)).step?.id).toBe('b');
  });
});
