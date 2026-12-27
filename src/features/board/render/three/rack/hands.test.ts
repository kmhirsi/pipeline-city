import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { emptyFit, OPENERS } from './handparts';
import type * as handpartsTypes from './handparts';
import { ServerHands } from './hands';
import type * as handsTypes from './hands';
import { CHASSIS } from './plan';
import { inTheWay, stepsBefore } from './poses';
import type * as posesTypes from './poses';

type Fit = ReturnType<typeof emptyFit>;
const DT = 1 / 60,
  WORN: string[] = [];
const here = (over: Partial<handpartsTypes.Place> = {}): handpartsTypes.Place => ({
  front: true,
  rear: true,
  wear: (row, k, what) => {
    WORN.push(`${row}${k} ${what ?? '-'}`);
    return true;
  },
  ...over,
});
const full = (): Fit => {
  const f = emptyFit();
  for (const row of [f.cpu, f.heatsink, f.dimm, f.card, f.fan, f.caddy, f.psu]) {
    row.fill('a');
  }
  return f;
};
const copy = (h: handsTypes.ServerHands): posesTypes.ServerPose => structuredClone(h.pose);
const flat = (p: posesTypes.ServerPose): [posesTypes.Step, number, number][] =>
  Object.entries(p).flatMap(([s, v]: [string, number | number[]]) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of a pose are its steps
    (typeof v === 'number' ? [v] : v).map((u, k): [posesTypes.Step, number, number] => [s as posesTypes.Step, k, u]),
  );

/** Runs to rest and checks each picture: one thing moves, no jump, and nothing goes through what is in its way. Returns the order the things moved in. */
function play(h: handsTypes.ServerHands, chassis: { d: number }, place = here()): string[] {
  const order: string[] = [];
  let still = 0;
  while (still < 150) {
    const was = copy(h);
    still = h.step(DT, place) ? 0 : still + 1;
    const now = flat(h.pose),
      moved = flat(was).flatMap(([s, k, u], j) => (now[j]?.[2] === u ? [] : [{ s, k, u, to: now[j]?.[2] ?? 0 }]));
    expect(moved.length).toBeLessThanOrEqual(1);
    for (const m of moved) {
      expect(Math.abs(m.to - m.u)).toBeLessThan(0.12);
      expect(inTheWay(h.pose, m.s, { k: m.k, chassis })).toStrictEqual([]);
      const name = `${m.s}${m.k}${m.to > m.u ? '+' : '-'}`;
      if (order.at(-1) !== name) {
        order.push(name);
      }
    }
  }
  return order;
}

describe('the hands on a server', () => {
  it('a server that nobody saw stands as the game has it', () => {
    const f = full();
    f.psu[1] = null;
    f.caddy[3] = null;
    const h = new ServerHands(f, CHASSIS.short);
    expect(h.pose.psu).toStrictEqual([0, 1]);
    // (an empty bay keeps its caddy)
    expect(h.pose.caddy[3]).toBe(0);
    expect(h.busy).toBe(false);
    expect(play(h, CHASSIS.short)).toStrictEqual([]);
  });

  it('a stick goes in once all that is in its way is open, and that stays open', () => {
    const f = full();
    f.dimm[2] = null;
    const h = new ServerHands(f, CHASSIS.short);
    h.set(full());
    expect(play(h, CHASSIS.short)).toStrictEqual(['slide0+', 'lid0+', 'riser0+', 'guide0+', 'dimm2-']);
    expect(h.pose.guide).toBe(1);
    h.shutAll();
    expect(play(h, CHASSIS.short)).toStrictEqual(['guide0-', 'riser0-', 'lid0-', 'slide0-']);
    expect(h.busy).toBe(false);
  });

  it('a processor comes out with its heatsink, and another one goes in under the same heatsink', () => {
    const h = new ServerHands(full(), CHASSIS.deep),
      none = full();
    none.cpu[1] = null;
    none.heatsink[1] = null;
    h.set(none);
    expect(play(h, CHASSIS.deep)).toStrictEqual([
      'slide0+',
      'lid0+',
      'guide0+',
      'heatsink1+',
      'plate1+',
      'cpu1+',
      'cpu1-',
      'plate1-',
    ]);
    const next = full();
    next.cpu[0] = 'b';
    next.cpu[1] = null;
    next.heatsink[1] = null;
    h.set(next);
    WORN.length = 0;
    expect(play(h, CHASSIS.deep)).toStrictEqual(['heatsink0+', 'plate0+', 'cpu0+', 'cpu0-', 'plate0-', 'heatsink0-']);
    expect(WORN).toStrictEqual(['cpu0 b']);
  });

  it('a drive is swapped from the front with the server shut in its rack', () => {
    const h = new ServerHands(full(), CHASSIS.short),
      f = full();
    f.caddy[5] = 'b';
    h.set(f);
    expect(play(h, CHASSIS.short)).toStrictEqual(['caddy5+', 'caddy5-']);
    expect(h.shown.caddy[5]).toBe('b');
  });

  it('a supply waits until its rear is in reach; the cable arm swings aside for it and back by itself', () => {
    const h = new ServerHands(full(), CHASSIS.deep),
      f = full();
    f.psu[0] = null;
    h.set(f);
    expect(h.rear).toBe(true);
    expect(play(h, CHASSIS.deep, here({ rear: false }))).toStrictEqual([]);
    expect(play(h, CHASSIS.deep)).toStrictEqual(['arm0+', 'psu0+', 'arm0-']);
    expect(h.rear).toBe(false);
  });

  it('a server of the half rack goes in before the rack rolls out for a supply, and comes out again after it', () => {
    const h = new ServerHands(full(), CHASSIS.short),
      f = full();
    h.open('lid');
    play(h, CHASSIS.short);
    f.psu[1] = null;
    h.set(f);
    expect(play(h, CHASSIS.short)).toStrictEqual(['lid0-', 'slide0-', 'psu1+', 'slide0+', 'lid0+']);
  });

  it('a movement that is called back turns round where it is, without a jump', () => {
    const h = new ServerHands(full(), CHASSIS.short);
    h.open('slide');
    for (let i = 0; i < 50; i++) {
      h.step(DT, here());
    }
    const { slide } = h.pose;
    expect(slide).toBeGreaterThan(0.2);
    expect(slide).toBeLessThan(0.8);
    expect(h.back()).toBe(true);
    let last = slide;
    const ways: number[] = [];
    for (let i = 0; i < 100; i++) {
      h.step(DT, here());
      ways.push(h.pose.slide - last);
      last = h.pose.slide;
    }
    expect(ways[0]).toBeGreaterThan(0);
    // (while it is on its way: it ends at once in its place, on its stops)
    const onWay = ways.slice(
        0,
        ways.findLastIndex((x) => x !== 0),
      ),
      turns = onWay.slice(1).map((x, i) => Math.abs(x - must(onWay[i], 'the picture before')));
    expect(Math.max(...turns)).toBeLessThan(0.004);
    expect(h.pose.slide).toBe(0);
    expect(h.back()).toBe(false);
  });

  it('a power cord leaves its inlet before its supply comes out, and goes in again after the new one', () => {
    const h = new ServerHands(full(), CHASSIS.deep),
      f = full(),
      off: number[] = [];
    f.psu[0] = 'b';
    h.set(f);
    for (let i = 0; i < 900; i++) {
      h.step(DT, here());
      off.push(must(h.pose.psu[0], 'the lower supply') * (1 - h.cords[0]));
    }
    expect(Math.max(...off)).toBe(0);
    expect([h.pose.psu, h.cords, h.shown.psu]).toStrictEqual([
      [0, 0],
      [0, 0, 0],
      ['b', 'a'],
    ]);
  });

  it('a power cord or a network cable that the game has out stays out, until it is plugged in', () => {
    const h = new ServerHands(full(), CHASSIS.deep, [true, false, false]);
    expect(h.cords).toStrictEqual([0, 1, 1]);
    h.set(full(), [true, true, true]);
    expect(h.rear).toBe(true);
    play(h, CHASSIS.deep);
    expect(h.cords).toStrictEqual([0, 0, 0]);
  });

  it('a step shuts what stands on it too, and Esc takes the last one back', () => {
    const h = new ServerHands(full(), CHASSIS.short);
    h.open('guide');
    expect(OPENERS.filter((s) => h.isOpen(s))).toStrictEqual(['slide', 'lid', 'riser', 'guide']);
    h.back();
    expect(OPENERS.filter((s) => h.isOpen(s))).toStrictEqual(['slide', 'lid', 'riser']);
    h.shut('lid');
    expect(OPENERS.filter((s) => h.isOpen(s))).toStrictEqual(['slide']);
  });

  it('a part in the hand opens the server for it, and a whole server is built and taken apart in order', () => {
    const h = new ServerHands(emptyFit(), CHASSIS.short);
    h.ready('heatsink');
    expect(play(h, CHASSIS.short)).toStrictEqual(['slide0+', 'lid0+', 'riser0+', 'guide0+']);
    h.ready(null);
    for (const f of [full(), emptyFit()]) {
      h.set(f);
      play(h, CHASSIS.short);
      expect(h.shown).toStrictEqual(f);
    }
    h.shutAll();
    play(h, CHASSIS.short);
    expect(h.busy).toBe(false);
    expect(stepsBefore('psu', CHASSIS.short)).toStrictEqual([]);
  });

  it('a part whose model is not ready waits outside', () => {
    const h = new ServerHands(full(), CHASSIS.short),
      f = full();
    f.caddy[0] = 'b';
    h.set(f);
    play(h, CHASSIS.short, here({ wear: () => false }));
    expect(h.pose.caddy[0]).toBe(1);
    expect(play(h, CHASSIS.short)).toStrictEqual(['caddy0-']);
  });
});
