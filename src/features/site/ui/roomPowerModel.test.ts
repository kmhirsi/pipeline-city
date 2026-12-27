import { describe, expect, it } from 'vitest';
import type { SnapSite } from '@/worker/protocol';
import * as model from './roomPowerModel';

const circuit = (over: Partial<model.SnapCircuit> = {}): model.SnapCircuit => ({
  id: 'room',
  name: 'Room circuit',
  amps: 15,
  ratedW: 1800,
  continuousW: 1440,
  owned: true,
  closed: true,
  warm: false,
  strain: 0,
  watts: 1000,
  tripIn: null,
  latchIn: 0,
  loads: [],
  ...over,
});

const site = (c: model.SnapCircuit, airC = 25): SnapSite => ({
  power: { cut: false, circuits: [c] },
  climate: { airC, outsideC: 20, heatW: 1000, heldW: 1450, normalC: 25, airCon: null },
});

const load = (id: string, watts: number, outlets: model.SnapLoad['outlets'] = ['room']): model.SnapLoad => ({
  id,
  name: id,
  kind: 'machine',
  watts,
  outlets,
});

const gear = (name: string, watts: number): model.SnapLoad => ({ ...load(name, watts), kind: 'gear' });

describe('the state of a circuit', () => {
  it.each([
    [{}, 'ok', 'Fine', '440 W left for all day.'],
    [{ watts: 1500 }, 'warn', 'Wire gets warm', '60 W over'],
    [{ watts: 1700, warm: true }, 'warn', 'Wire is warm', '260 W over'],
    [{ watts: 2000, tripIn: 90 }, 'bad', 'Trips in 1m 30s', '15 A'],
    [{ watts: 0, closed: false, latchIn: 20 }, 'bad', 'Tripped', '20s'],
    [{ watts: 0, closed: false }, 'bad', 'Off', 'Take load away'],
  ] as const)('%o: %s, %s', (over, ...said) => {
    const [tone, word, say] = said;
    const state = model.stateOf(circuit(over));
    expect([state.tone, state.word]).toStrictEqual([tone, word]);
    expect(state.say).toContain(say);
  });
});

describe('the bar', () => {
  it('is as long as the rating, with a part for each thing that takes power', () => {
    const bar = model.barOf(circuit({ watts: 900, loads: [load('a', 540), load('b', 360), load('c', 0)] }));
    expect(bar.segments.map((s) => s.share)).toStrictEqual([0.3, 0.2]);
    expect([bar.continuous, bar.rated]).toStrictEqual([0.8, 1]);
  });

  it('puts the small things of the desk in one part', () => {
    const rows = model.rowsOf(
      circuit({ loads: [load('a', 30), gear('Monitor', 27), gear('Modem', 9), gear('Laptop', 0)] }),
    );
    expect(rows).toMatchObject([{ kind: 'gear', watts: 36, parts: 'Monitor 27 W, Modem 9 W' }, { id: 'a' }]);
  });

  it('grows with a load over the rating, so that the limit moves in', () => {
    expect(model.barOf(circuit({ watts: 3600 })).rated).toBe(0.5);
  });
});

describe('what the player hears of', () => {
  it('is quiet on a short peak, and speaks of a breaker that lets go soon', () => {
    const peak = site(circuit({ watts: 1900, tripIn: 500 }));
    expect([model.trouble(peak), model.alertsOf(peak)]).toStrictEqual([null, []]);
    const soon = site(circuit({ watts: 2400, tripIn: 60 }));
    expect(model.trouble(soon)?.tone).toBe('bad');
    expect(model.alertsOf(soon)[0]?.text).toContain('lets go soon');
  });

  it('tells a trip each time, and says nothing of a breaker that the player switches off', () => {
    const tripped = site(circuit({ closed: false, latchIn: 9 }));
    const off = site(circuit({ closed: false }));
    expect(model.alertsOf(tripped)).toMatchObject([{ always: true }]);
    expect(model.alertsOf(off)).toStrictEqual([]);
  });

  it('tells of a hot room', () => {
    const hot = site(circuit(), 31);
    expect(model.alertsOf(hot)[0]?.text).toContain('31 °C');
    expect(model.airState(hot.climate).word).toBe('Hot room');
  });
});

describe('a cord', () => {
  it('moves where the other circuit has an outlet', () => {
    const c = circuit();
    expect(model.otherOutlet(c, load('a', 1))).toBeNull();
    expect(model.otherOutlet(c, load('a', 1, ['room', 'rack']))).toBe('rack');
  });
});
