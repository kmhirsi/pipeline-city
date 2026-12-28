import { describe, expect, it } from 'vitest';
import type { HeatPart } from '../../sim/heat/types';
import * as past from './heatHistory';
import { HeatPasts } from './heatPasts';
import { PLOT, plotOf, spread } from './plotLines';

const part = (tempC: number): HeatPart => ({
  id: 'dev1',
  ids: ['dev1'],
  kind: 'cpu',
  tempC,
  limitC: 70,
  near: 0.5,
  tone: 'ok',
});
const AIR = { flow: 1, riseC: 5 };
const model = (tempC: number): past.Read => ({
  items: [part(tempC)],
  from: { airC: 25, air: { north: AIR, cards: AIR, bay: AIR }, loop: { coolantC: tempC - 2, side: 'front' } },
});

function filled(ticks: number): past.HeatHistory {
  const h = new past.HeatHistory();
  for (let t = 0; t <= ticks; t++) {
    h.add(t, model(30 + t / 10));
  }
  return h;
}

describe('the last minutes', () => {
  it('has a sample every five ticks, and forgets what is older than five minutes', () => {
    const { samples } = filled(1000);
    expect(samples).toHaveLength(61);
    expect([samples[0]?.tick, samples.at(-1)?.tick]).toStrictEqual([700, 1000]);
  });

  it('starts over after a hole, and when the clock goes back', () => {
    const h = filled(100);
    h.add(400, model(50));
    expect(h.samples).toHaveLength(1);
    h.add(10, model(50));
    expect(h.samples.map((s) => s.tick)).toStrictEqual([10]);
  });

  it('keeps its list while no sample comes in: the plot is not drawn again', () => {
    const h = filled(100),
      { samples } = h;
    expect(h.add(102, model(50))).toBe(false);
    expect(h.samples).toBe(samples);
  });
});

describe('the machines out of view', () => {
  it('have a line of their hottest part when the player goes there, on one clock for all', () => {
    const pasts = new HeatPasts();
    for (let t = 0; t <= 50; t += 10) {
      pasts.of(2).glance(pasts.time(1, 9000 + t), { kind: 'cpu', tempC: 40 + t / 10 });
    }
    pasts.of(2).add(pasts.time(2, 20), model(45));
    pasts.of(2).add(pasts.time(2, 25), model(46));
    const { samples } = pasts.of(2),
      plot = plotOf(samples, { part: part(46), tag: 'dev1', roomC: 25 });
    expect(samples.at(-1)?.tick).toBe(55);
    expect(plot.lines.map((l) => l.label)).toStrictEqual(['Processor']);
  });

  it('start over when another game is loaded', () => {
    const pasts = new HeatPasts();
    pasts.of(2).glance(pasts.time(1, 500), { kind: 'cpu', tempC: 40 });
    pasts.of(2).glance(pasts.time(1, 3), { kind: 'cpu', tempC: 30 });
    expect(pasts.of(2).samples).toHaveLength(1);
  });
});

describe('the plot', () => {
  it('draws the part, its water and the air inside its frame, under the limit', () => {
    const plot = plotOf(filled(180).samples, { part: part(48), tag: 'dev1', roomC: 25 });
    expect(plot.lines.map((l) => l.label)).toStrictEqual(['Processor', 'Water', 'Case air']);
    expect(plot.since).toBe('3 min ago');
    const ys = plot.lines.flatMap((l) => [...l.path.matchAll(/ (?<y>[\d.]+)/gu)].map((m) => Number(m.groups?.['y'])));
    expect(Math.min(...ys)).toBeGreaterThan(plot.limitY);
    expect(Math.max(...ys)).toBeLessThanOrEqual(PLOT.bottom);
  });

  it('has no line before there are two samples', () => {
    expect(plotOf(filled(0).samples, { part: part(48), tag: 'dev1', roomC: 25 }).lines).toStrictEqual([]);
  });

  it('keeps the words of lines that lie together apart, in their order', () => {
    const at = spread([20, 40, 41, 42]);
    expect(at).toStrictEqual([20, 40, 57, 74]);
    const low = spread([140, 145, 146]);
    expect(low.toSorted((a, b) => a - b)).toStrictEqual(low);
    expect(Math.max(...low)).toBeLessThanOrEqual(PLOT.bottom);
  });
});
