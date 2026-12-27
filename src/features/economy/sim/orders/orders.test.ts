import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Game } from '@/worker/game/game';
import { shop } from '../../../business/sim/testkit';
import { ORDER } from './config';
import type { Order } from './book';

const QUIET = { baseDemandPerTick: 0, startQueue: [] };

/** A PC of level 6 on the network, without other clients. */
function quiet(): Game {
  const g = shop(6, { seed: 5, economy: QUIET });
  for (let i = 0; i < 300 && !g.networkLinked; i++) {
    g.advanceBaseTick();
  }
  return g;
}

const offerOf = (g: Game, what: 'batch' | 'rush'): string =>
  must(
    g.ordersSnap()?.offers.find((o) => o.id.endsWith(what)),
    what,
  ).id;

/** Takes the batch and makes it an order for `terms`. */
function take(g: Game, terms: Partial<Order>): Order {
  expect(g.acceptOrder(offerOf(g, 'batch'))).toStrictEqual({ ok: true });
  return Object.assign(must(g.orders.active, 'an order'), terms);
}

function advance(g: Game, ticks: number, until: () => boolean = () => false): void {
  for (let i = 0; i < ticks && !until(); i++) {
    g.advanceBaseTick();
  }
}

/** The key of a job that comes over the network now. */
const coming = (g: Game, id: number | undefined) =>
  must(
    [...g.offersQ.waiting(), ...g.downloads.map((t) => t.key)].find((k) => k.id === id),
    'its job',
  );

/** What the page would write to a file and read back. */
// oxlint-disable-next-line unicorn/prefer-structured-clone -- a save file is JSON: it drops what a clone keeps
const asFile = (g: Game): unknown => JSON.parse(JSON.stringify(g.toSave()));

const over = (g: Game) => () => !g.orders.active;
const lastJob = (g: Game) => must(g.jobLog.at(-1), 'a job in the log');

describe('client orders', () => {
  it('an order that is met adds its bonus and helps the name with its clients', () => {
    const g = quiet();
    take(g, { kind: 'loan', count: 2, bonus: 500 });
    const { rep } = g.trade.s.types.maths;
    advance(g, 600, over(g));
    expect(g.orders.ended[0]).toMatchObject({ how: 'met', done: 2, count: 2 });
    expect(g.jobLog.filter((e) => e.outcome === 'done').map((e) => e.type)).toStrictEqual(['loan', 'loan']);
    expect(g.log.some((e) => e.text.includes('$500 bonus'))).toBe(true);
    expect(g.trade.s.types.maths.rep).toBeGreaterThanOrEqual(Math.min(100, rep + ORDER.rep));
  });

  it('one order at a time; an offer that is gone, or that the PC cannot run, is refused', () => {
    const g = quiet();
    expect(g.acceptOrder('0-1-batch').ok).toBe(false);
    expect(g.stopOrder().ok).toBe(false);
    take(g, {});
    expect(g.acceptOrder(offerOf(g, 'rush'))).toMatchObject({ ok: false });
    expect(g.ordersSnap()?.offers).toHaveLength(1);
    expect(g.stopOrder()).toStrictEqual({ ok: true });
    expect(g.orders.active).toBeNull();
  });

  it('sends a few jobs at a time and leaves places in the queue for others', () => {
    const g = quiet();
    const o = take(g, { count: 50 });
    let most = 0;
    advance(g, 400, () => {
      most = Math.max(most, o.keys.length);
      return false;
    });
    expect(most).toBe(ORDER.ahead);
    expect(o.done).toBeGreaterThan(0);
  });

  it('its client goes online with the link: no job stays on the desk', () => {
    const g = shop(6, { seed: 5, economy: QUIET });
    const o = take(g, { count: 50 });
    advance(g, 5);
    expect(g.networkLinked).toBe(false);
    expect(g.tray.waiting()).toHaveLength(ORDER.ahead);
    advance(g, 300, () => o.done > 0);
    expect(o.done).toBe(1);
    expect(g.tray.waiting()).toHaveLength(0);
  });

  it('sends nothing while the machine is off', () => {
    const g = quiet();
    const o = take(g, { count: 50 });
    g.powerButton();
    advance(g, 100);
    expect(o.sent).toBe(0);
  });

  it('a job of a rush that runs too long pays a part and does not count', () => {
    const g = quiet();
    const slow = take(g, { kind: 'loan', count: 9, limit: 1 });
    advance(g, 300, () => g.jobLog.length > 0);
    expect(slow.done).toBe(0);
    const half = lastJob(g).payout;
    slow.limit = 1000;
    const before = g.jobLog.length;
    advance(g, 300, () => g.jobLog.length > before);
    expect(slow.done).toBe(1);
    expect(half / lastJob(g).payout).toBeCloseTo(ORDER.rush.slow, 1);
  });

  it('its jobs keep the usual price, whatever the player asks of others', () => {
    const g = quiet();
    g.setPrice('maths', 'premium');
    const o = take(g, { kind: 'loan', count: 9 });
    advance(g, 5, () => o.keys.length > 0);
    const [id] = o.keys;
    const key = coming(g, id);
    expect(g.priceOf(key)).toBe(1);
    expect(g.priceOf({ ...key, id: -1 })).toBeGreaterThan(1);
  });

  it('when the time is over it takes back what waits, without a bonus or a penalty', () => {
    const g = quiet();
    const o = take(g, { count: 50 });
    advance(g, 60);
    const { money, declined, expired } = g;
    o.endsAt = g.baseTick + 1;
    advance(g, 1);
    expect(g.orders.ended[0]).toMatchObject({ how: 'missed' });
    expect(g.offersQ.waiting()).toHaveLength(0);
    expect(g.declined).toBe(declined);
    expect(g.expired).toBe(expired);
    expect(g.money).toBeGreaterThanOrEqual(money - 5);
  });
});

describe('client orders and the save', () => {
  it('a game that never took one has nothing in its save', () => {
    const g = quiet();
    advance(g, 50);
    expect(g.toSave().orders).toBeUndefined();
    const back = Game.fromSave(asFile(g));
    expect(back.ordersSnap()?.known).toBe(false);
  });

  it('an order goes on after a load', () => {
    const g = quiet();
    take(g, { kind: 'loan', count: 3 });
    advance(g, 60);
    const back = Game.fromSave(asFile(g), { ...QUIET, levelGating: false });
    expect(back.orders).toStrictEqual(g.orders);
    back.powerButton();
    advance(back, 900, over(back));
    expect(back.orders.ended[0]).toMatchObject({ how: 'met', done: 3 });
  });

  it('refuses a block that is not whole', () => {
    const g = quiet();
    take(g, {});
    const saved = g.toSave();
    const active = must(saved.orders?.active, 'the order');
    const load = (orders: unknown) => () => Game.fromSave({ ...saved, orders });
    expect(load({ active: { ...active, kind: 'no-such' }, taken: 'x', ended: [] })).toThrow(/orders/u);
    expect(load({ active: null, taken: 'x', ended: [{}] })).toThrow(/orders/u);
    expect(load(5)).toThrow(/orders/u);
  });

  it('there are none in the sandbox', () => {
    expect(new Game({ seed: 1, sandbox: true, preassembled: true }).ordersSnap()).toBeUndefined();
  });
});
