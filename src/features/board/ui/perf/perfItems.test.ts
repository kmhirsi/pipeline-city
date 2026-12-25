import { describe, expect, it } from 'vitest';
import { bytesText, ipcText, mbitText, metric, percentMetric } from '../../render/perf/metric';
import type { PerfReading } from '../../render/perf/types';
import { drivesOf, itemsOf, slowedBy, split } from './perfItems';
import { boardCards, casePills } from './perfPick';

const reading = (r: Partial<PerfReading> & Pick<PerfReading, 'id' | 'kind' | 'main'>): PerfReading => ({
  name: r.id,
  deviceIds: [r.id],
  state: 'active',
  details: [],
  strain: 0,
  ...r,
});
const bytes = (value: number, limit: number) =>
  metric({ key: 'moved', label: 'Data moved', value, limit, unit: 'B/s', text: bytesText(value) });
const ipc = metric({ key: 'ipc', label: 'IPC', value: 1, limit: 4, unit: 'IPC', text: ipcText(1) });
const idle = metric({ key: 'moved', label: 'Data moved', value: null, unit: 'B/s', text: 'idle' });

const cpu = reading({ id: 'dev1', kind: 'cpu', main: ipc });
const ram = reading({ id: 'ram', kind: 'ram', main: bytes(64, 640), strain: 0.6, deviceIds: ['s1', 's2'] });
const drive = (id: string, busy: number) =>
  reading({ id, kind: 'storage', main: bytes(100, 400), details: [percentMetric('busy', 'Busy', busy)] });
const lan = reading({
  id: 'lan',
  kind: 'nic',
  deviceIds: [],
  main: metric({ key: 'down', label: 'Down', value: 40, limit: 100, unit: 'Mbit/s', text: mbitText(40) }),
});
const gpu = (k: number) => reading({ id: `gpu${k}`, kind: 'gpu', main: percentMetric('lanes', 'Lanes', k / 10) });
const spare = reading({ id: 'nic1', kind: 'nic', state: 'idle', main: idle });
const none: ReadonlySet<string> = new Set();
const ids = (items: { id: string }[]) => items.map((x) => x.id);

describe('the numbers of a part', () => {
  it.each([
    ['146 B/s', ['146', 'B/s']],
    ['64+ B/s', ['64+', 'B/s']],
    ['<0.1 Mbit/s', ['<0.1', 'Mbit/s']],
    ['burnt out', ['burnt out', '']],
    ['42%', ['42%', '']],
  ])('splits "%s"', (text, parts) => {
    expect(split(text)).toStrictEqual(parts);
  });

  it('gives the RAM the bar of the wait, not of its speed, and says that writes are not counted', () => {
    expect(itemsOf([ram], null)[0]).toMatchObject({
      num: '64',
      unit: 'B/s',
      bar: 0.6,
      caption: 'The processor waits for the RAM 60% of the time',
      note: 'Reads only: writes are not counted.',
    });
  });

  it('gives the processor its share of its own maximum', () => {
    expect(itemsOf([cpu], null)[0]).toMatchObject({ bar: 0.25, caption: "25% of this processor's 4 IPC" });
  });

  it('gives an idle part no bar', () => {
    const items = itemsOf([reading({ id: 'd1', kind: 'storage', state: 'idle', main: idle })], null);
    expect(items[0]).toMatchObject({ num: 'idle', unit: '', bar: null });
  });

  it('numbers two parts of a kind', () => {
    const items = itemsOf([drive('d1', 0), drive('d2', 0), cpu], null);
    expect(items.map((x) => x.name)).toStrictEqual(['Drive 1', 'Drive 2', 'CPU']);
  });
});

describe('the drives together', () => {
  it('add up what they move and show how busy the busiest is', () => {
    const readings = [drive('d1', 0.2), drive('d2', 0.7)],
      all = drivesOf(readings, itemsOf(readings, { id: 'd2', reason: 'why' }));
    expect(all).toMatchObject({ id: 'drives', num: '200', unit: 'B/s', bar: 0.7, why: 'why', devices: ['d1', 'd2'] });
  });

  it('are the drive itself when there is one, and none without', () => {
    const one = [drive('d1', 0)];
    expect(drivesOf(one, itemsOf(one, null))?.id).toBe('d1');
    expect(drivesOf([cpu], itemsOf([cpu], null))).toBeNull();
  });
});

describe('which parts show', () => {
  it('shows five pills on the case: the slow part first, no port without a cable', () => {
    const readings = [cpu, ram, drive('d1', 0.1), drive('d2', 0.1), lan, spare, gpu(9), gpu(8), gpu(1)];
    const pills = casePills(readings, itemsOf(readings, { id: 'gpu1', reason: 'why' }), none);
    expect(ids(pills)).toStrictEqual(['gpu1', 'ram', 'dev1', 'gpu9', 'gpu8']);
  });

  it('keeps a pill that shows when another part is used a little more', () => {
    const readings = [cpu, ram, gpu(5), gpu(6), lan, drive('d1', 0.5)],
      items = itemsOf(readings, null);
    expect(ids(casePills(readings, items, none))).toStrictEqual(['ram', 'dev1', 'gpu6', 'gpu5', 'd1']);
    const kept = casePills(readings, items, new Set(['lan']));
    expect(ids(kept)).toContain('lan');
  });

  it('shows each drive on the board, and nothing of a PC that is off', () => {
    const cards = boardCards(itemsOf([drive('d1', 0.1), drive('d2', 0.2)], null), none);
    expect(ids(cards)).toStrictEqual(['d2', 'd1']);
    const off = itemsOf([reading({ id: 'dev1', kind: 'cpu', main: ipc, state: 'off' })], null);
    expect(boardCards(off, none)).toStrictEqual([]);
  });
});

describe('the line on the tag', () => {
  const items = itemsOf([cpu, ram], null, []);

  it.each([
    ['ram', 'Slowed by the RAM'],
    ['dev1', 'Slowed by the processor'],
    ['isp', 'Slowed by the internet plan'],
  ])('names %s', (id, line) => {
    expect(slowedBy({ id, reason: '' }, items)).toBe(line);
  });

  it('names an AI card, which has no reading', () => {
    const b = { id: 'dev9', reason: 'why' };
    expect(slowedBy(b, itemsOf([cpu], b, ['dev9']))).toBe('Slowed by the AI card');
  });

  it('names nothing without a bottleneck', () => {
    expect(slowedBy(null, items)).toBeNull();
    expect(slowedBy({ id: 'gone', reason: '' }, items)).toBeNull();
  });
});
