import { describe, expect, it } from 'vitest';
import { metric } from '../../render/perf/metric';
import type { PerfReading, PerfState } from '../../render/perf/types';
import { layPills } from './layPills';
import { leaderOf } from './leader';
import { itemsOf } from './perfItems';
import { grouped, resting, Settle } from './perfRest';

const reading = (id: string, state: PerfState, kind: PerfReading['kind'] = 'storage'): PerfReading => ({
  id,
  kind,
  name: id,
  deviceIds: [id],
  state,
  main: metric({ key: 'moved', label: 'Moved', value: null, unit: 'B/s', text: state }),
  details: [],
  strain: 0,
});
const states = (list: readonly PerfReading[]) => list.map((r) => r.state);
const rest = [reading('d1', 'idle')],
  works = [reading('d1', 'active')];

describe('when a part goes to rest', () => {
  it('shows a part that never worked at rest at once', () => {
    expect(states(new Settle().take(rest, true, 0))).toStrictEqual(['idle']);
  });

  it('keeps the numbers of a part that stopped for two seconds', () => {
    const settle = new Settle();
    settle.take(works, true, 0);
    settle.take(works, true, 500);
    const seen = [600, 2499, 2500].map((now) => states(settle.take(rest, true, now)));
    expect(seen).toStrictEqual([['active'], ['active'], ['idle']]);
  });

  it('forgets them when the PC goes off', () => {
    const settle = new Settle();
    settle.take(works, true, 0);
    settle.take([reading('d1', 'off')], false, 10);
    expect(states(settle.take(rest, true, 20))).toStrictEqual(['idle']);
  });

  it('keeps the tag of the part that is named as the slow one', () => {
    expect(itemsOf(rest, { id: 'd1', reason: 'why' }).map((x) => resting(x))).toStrictEqual([false]);
  });
});

describe('the parts of a kind that rest', () => {
  it('share one item with a count, beside the one that works', () => {
    const items = itemsOf(
      [reading('d1', 'idle'), reading('d2', 'active'), reading('d3', 'idle'), reading('c', 'idle', 'cpu')],
      null,
    );
    expect(grouped(items).map((x) => [x.id, x.name, x.count, x.devices])).toStrictEqual([
      ['rest:storage', 'Drives', 2, ['d1', 'd3']],
      ['d2', 'Drive 2', 1, ['d2']],
      ['c', 'CPU', 1, ['c']],
    ]);
  });
});

const field = { free: { x: 0, y: 0, w: 1000, h: 800 }, gap: 8, blocked: [], parts: [] };
const tag = { w: 120, h: 34 };
const pillsOf = (list: readonly PerfReading[], y: number) =>
  itemsOf(list, null).map((item) => ({
    it: item,
    part: { x: 400, y, w: 100, h: 60 },
    was: undefined,
    w: tag.w,
    h: tag.h,
  }));

describe('the layout of chips and tags', () => {
  const at = pillsOf(works, 300);

  it('puts a chip on the middle of its part and keeps the tags off it', () => {
    expect(layPills(at, field).get('d1')?.spot?.slot).toBe('below');
    const laid = layPills([...at, ...pillsOf([reading('d2', 'idle')], 360)], field);
    expect(laid.get('d2')?.spot).toStrictEqual({ x: 390, y: 373, slot: 'on0,0' });
    expect(laid.get('d1')?.spot?.slot).toBe('right');
  });

  it('keeps a chip in the case when its part shows there, also when most of the part is outside', () => {
    const home = { x: 380, y: 30, w: 840, h: 700 };
    const chips = itemsOf([reading('d2', 'idle')], null).map((item) => ({
      it: item,
      part: { x: 90, y: 510, w: 470, h: 60 },
      w: 24,
      h: 24,
      was: undefined,
    }));
    const inCase = layPills(chips, { ...field, home }).get('d2')?.spot;
    expect(inCase).toStrictEqual({ x: 458, y: 528, slot: 'on0,0' });
    const pushed = layPills(chips, { ...field, home, blocked: [{ x: 440, y: 500, w: 700, h: 80 }] }).get('d2')?.spot;
    expect(pushed?.x).toBeGreaterThanOrEqual(home.x);
  });

  it('moves a chip aside when a tag has no other room at its part', () => {
    const blocked = [
      { x: 0, y: 0, w: 1000, h: 360 },
      { x: 0, y: 410, w: 380, h: 390 },
      { x: 520, y: 360, w: 480, h: 440 },
    ];
    const laid = layPills([...at, ...pillsOf([reading('d2', 'idle')], 360)], { ...field, blocked });
    expect(laid.get('d1')?.spot?.slot).toBe('below');
    expect(laid.get('d2')?.spot?.slot).toBe('on-1.2,0');
  });

  it('draws a line only for a tag that is away from its part or out of the case', () => {
    expect(layPills(at, field).get('d1')?.line).toBeNull();
    const far = layPills(at, { ...field, blocked: [{ x: 250, y: 285, w: 450, h: 125 }] }).get('d1');
    expect(far?.spot?.slot).toMatch(/-far$/u);
    expect(far?.line?.length).toBeGreaterThan(20);
    const part = { x: 400, y: 300, w: 100, h: 60 },
      home = { x: 390, y: 200, w: 400, h: 400 };
    expect(leaderOf({ x: 272, y: 310, ...tag }, part, { gap: 8, home })?.length).toBeGreaterThan(8);
  });
});
