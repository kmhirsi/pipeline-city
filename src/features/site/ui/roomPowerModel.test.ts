import { describe, expect, it } from 'vitest';
import { roomAccount } from '@/core/ui/testdata.fleet';
import type { SnapSite } from '@/worker/game/typesSite';
import type { SnapBattery, SnapCircuit, SnapLoad } from '../sim/snapTypes';
import { batteryState } from './batteryModel';
import * as model from './roomPowerModel';

const circuit = (over: Partial<SnapCircuit> = {}): SnapCircuit => ({
  id: 'room',
  name: 'Room circuit',
  amps: 10,
  ratedW: 2300,
  continuousW: 1840,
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

const site = (c: SnapCircuit, airC = 25): SnapSite => ({
  racks: [],
  power: { cut: false, circuits: [c], batteries: [], strips: {} },
  climate: { ...roomAccount().climate, airC, heatW: 1000 },
});

const load = (id: string, watts: number, outlets: SnapLoad['outlets'] = ['room']): SnapLoad => ({
  id,
  name: id,
  kind: 'machine',
  watts,
  outlets,
});

const gear = (name: string, watts: number): SnapLoad => ({ ...load(name, watts), kind: 'gear' });

describe('the state of a circuit', () => {
  it.each([
    [{}, 'ok', 'Fine', '840 W left for all day.'],
    [{ watts: 1900 }, 'warn', 'Wire gets warm', '60 W over'],
    [{ watts: 2100, warm: true }, 'warn', 'Wire is warm', '260 W over'],
    [{ watts: 2500, tripIn: 90 }, 'bad', 'Trips in 1m 30s', '10 A'],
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
    const bar = model.barOf(circuit({ watts: 1150, loads: [load('a', 690), load('b', 460), load('c', 0)] }));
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
    expect(model.barOf(circuit({ watts: 4600 })).rated).toBe(0.5);
  });
});

describe('what the player hears of', () => {
  it('is quiet on a short peak, and speaks of a breaker that lets go soon', () => {
    const peak = site(circuit({ watts: 2400, tripIn: 500 }));
    expect([model.trouble(peak), model.alertsOf(peak)]).toStrictEqual([null, []]);
    const soon = site(circuit({ watts: 3000, tripIn: 60 }));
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
  it('moves where another outlet is in reach', () => {
    expect(model.otherOutlets('room', load('a', 1))).toStrictEqual([]);
    expect(model.otherOutlets('room', load('a', 1, ['room', 'rack', 'battery']))).toStrictEqual(['rack', 'battery']);
  });
});

const battery = (over: Partial<SnapBattery> = {}): SnapBattery => ({
  rack: 'half',
  circuit: 'room',
  circuits: ['room'],
  mode: 'line',
  charge: 1,
  health: 1,
  worn: false,
  watts: 400,
  maxW: 1350,
  leftIn: 2400,
  loads: [load('a', 400)],
  ...over,
});
const withBattery = (b: SnapBattery): SnapSite => {
  const room = site(circuit());
  return { ...room, power: { ...room.power, batteries: [b] } };
};

describe('a battery supply', () => {
  it.each([
    [{}, 'ok', 'Ready'],
    [{ mode: 'charging', charge: 0.4 }, 'ok', 'Charging'],
    [{ worn: true, health: 0.7 }, 'warn', 'Worn out'],
    [{ watts: 1500 }, 'warn', 'Too much on it'],
    [{ mode: 'battery', leftIn: 90 }, 'bad', '1m 30s left'],
    [{ mode: 'off', charge: 0 }, 'bad', 'Dark'],
  ] as const)('%o: %s, %s', (over, tone, word) => {
    expect(batteryState(battery(over))).toMatchObject({ tone, word });
  });

  it('is in the top bar and in the notices while its cells carry the load, and when they are nearly empty', () => {
    const quiet = withBattery(battery());
    expect([model.trouble(quiet), model.alertsOf(quiet)]).toStrictEqual([null, []]);
    const carries = withBattery(battery({ mode: 'battery' }));
    expect(model.trouble(carries)?.word).toBe('Battery 40m 00s');
    expect(model.alertsOf(carries)[0]?.text).toContain('carries 400 W');
    const low = withBattery(battery({ mode: 'battery', leftIn: 60 }));
    expect(model.alertsOf(low)[0]?.text).toContain('nearly empty');
  });

  it('says nothing with nothing on it', () => {
    const empty = withBattery(battery({ mode: 'off', loads: [] }));
    expect(model.alertsOf(empty)).toStrictEqual([]);
  });
});
