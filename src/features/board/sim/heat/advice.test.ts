// Each piece of advice of the Airflow overlay, on machines that the game's own thermal model has warmed up: what it says, and that the machine is cooler once the
// player has done it.
import { describe, expect, it } from 'vitest';
import { Prng } from '@/core/sim';
import { allCables, createBoard, deviceSpec, install, isServer, setClock, ThermalModel } from '..';
import type * as sim from '..';
import { fanPowerOf } from '../fanpower';
import { requireDefined } from '../requireDefined';
import { adviceFor, adviceOf, machineHeat } from './advice';
import { heatParts, heatSteps, hottest } from './parts';
import { heatOfModel } from './read';
import { afterFix, settlesAt, withFix } from './settle';
import type { HeatIn, HeatKind, HeatPart } from './types';

type Board = sim.Board;
type Cables = sim.Cables;
type Loads = sim.Loads;

const BUSY: Loads = { cpu: 1, ram: 1, gpu: 1, npu: 1, storage: 0.1, nic: 0.1 };

function machine(board: Board, parts: readonly (string | [spec: string, slot: string])[]): Board {
  for (const p of parts) {
    const [spec, slot] = typeof p === 'string' ? [p] : p,
      r = install(board, spec, slot);
    expect(`${spec} ${slot ?? ''}: ${r.ok ? '' : r.reason}`).toBe(`${spec} ${slot ?? ''}: `);
  }
  return board;
}

const must = <T>(value: T | null | undefined): T => requireDefined(value, 'a value');

interface Run {
  airC?: number;
  airCon?: boolean;
  cables?: Cables;
  loads?: Loads;
}
/** The machine at full load, once its heat has settled. */
function warm(board: Board, { airC = 25, airCon = false, cables = allCables(board), loads = BUSY }: Run = {}): HeatIn {
  const th = new ThermalModel(new Prng(1));
  th.ambientC = airC;
  for (let i = 0; i < 600; i++) {
    th.step(structuredClone(board), { loads, powered: true, fans: fanPowerOf(board, cables) });
  }
  return heatOfModel(th, { board, cables, airCon });
}
const partIn = (s: HeatIn, kind: HeatKind): HeatPart => must(heatParts(s).find((p) => p.kind === kind));
const says = (s: HeatIn, kind: HeatKind): ReturnType<typeof adviceFor> => adviceFor(s, partIn(s, kind));

/** What the advice does to the part, °C: under 0 it is cooler. */
function gain(s: HeatIn, kind: HeatKind): number {
  const part = partIn(s, kind),
    fix = must(adviceFor(s, part).fix),
    next = must(withFix(s, fix));
  return must(settlesAt(next, part, s.airC)) - (settlesAt(s, part, s.airC) ?? 200);
}

const BASE = ['cpu5h', 'ram2', 'psu4', 'ssd1', 'vsink1'];
const FRONT: [string, string][] = [0, 1, 2].map((k) => ['fan140', `front${k}`]);
const LOOP = [...BASE, 'cooler2', ...FRONT];
/** The same with a processor that is easy to cool, and a supply that has a bigger one. */
const MILD = ['cpu4', 'ram2', 'psu3', 'ssd1', 'vsink1', 'cooler2', ...FRONT];
/** A full tower. */
const tower = (...parts: readonly (string | [string, string])[]): Board => machine(createBoard(3, 3), parts);
const server = (...parts: readonly (string | [string, string])[]): Board => {
  const b = createBoard(4);
  b.caseTier = 5;
  return machine(b, parts);
};

const partOfId = (b: Board, id: string): string => deviceSpec(must(b.devices.find((d) => d.id === id))).kind;
/** Something is taken off its header. */
const without = (board: Board, ...ids: string[]): Cables => ({
  ...allCables(board),
  ...Object.fromEntries(ids.map((id) => [id, false])),
});
const shop = (id: string, slot: string): object => ({ do: 'shop', id, slot });

/** The kind that speaks when the parts are this warm, and all others cool. */
function hottestAt(s: HeatIn, temps: Partial<Record<string, number>>): HeatKind | undefined {
  const parts = heatParts({ ...s, vrmC: 40, tempOf: (id) => temps[partOfId(s.board, id)] ?? 30 });
  return hottest(parts)?.kind;
}

describe('the parts and the way of their heat', () => {
  const s = warm(tower(...LOOP, ['rad1', 'rad-front']));

  it('speaks of the part that is the nearest to its limit, not of the one with the most degrees', () => {
    expect(hottestAt(s, { cpu: 60, storage: 53 })).toBe('storage');
    expect(hottestAt(s, { cpu: 69, storage: 40 })).toBe('cpu');
  });

  it('counts the sticks as one part, and the regulators as parts', () => {
    const kinds = heatParts({ ...s, board: tower(...LOOP, 'ram2') }).map((p) => p.kind);
    expect(kinds).toStrictEqual(['cpu', 'ram', 'storage', 'vrm', 'ram-vrm']);
  });

  it('turns amber at 10 degrees or less to go, and red at the limit', () => {
    const tones = [59, 60, 70].map((t) => partIn({ ...s, tempOf: () => t }, 'cpu').tone);
    expect(tones).toStrictEqual(['ok', 'warn', 'bad']);
  });

  it('gives steps that add up to what the part is over the room', () => {
    for (const p of heatParts(s)) {
      const sum = heatSteps(s, p).reduce((n, x) => n + x.degC, 0);
      expect(sum).toBeCloseTo(p.tempC - s.airC, 5);
    }
  });
});

describe('the advice for a part that is hot', () => {
  it('radiator: the water costs the most degrees, and the next radiator is better', () => {
    const s = warm(tower(...LOOP, ['rad1', 'rad-front']));
    expect(says(s, 'cpu')).toStrictEqual({ cause: 'radiator', best: false, fix: shop('rad2', 'rad-front') });
    expect(gain(s, 'cpu')).toBeLessThan(-3);
  });

  it('radiator: with the best one fitted it says so, and that a lower clock helps', () => {
    const board = tower(...LOOP, ['rad3', 'rad-front']),
      s = warm(board),
      said = says(s, 'cpu');
    expect(said).toMatchObject({ cause: 'radiator', best: true, fix: { do: 'clock' } });
    const slow = structuredClone(board);
    expect(setClock(slow, must(said.fix).id, 1).ok).toBe(true);
    expect(partIn(warm(slow), 'cpu').tempC).toBeLessThan(partIn(s, 'cpu').tempC - 3);
  });

  it('pump: the cable of the pump is out', () => {
    const board = tower(...LOOP, ['rad1', 'rad-front']),
      s = warm(board, { cables: without(board, 'cpufan') });
    expect(says(s, 'cpu')).toStrictEqual({ cause: 'pump', best: false, fix: { do: 'look', id: 'seat.cpufan' } });
    expect(gain(s, 'cpu')).toBeLessThan(-10);
  });

  it('fan not plugged in: a fan of the radiator', () => {
    const board = tower(...LOOP, ['rad1', 'rad-front']),
      s = warm(board, { cables: without(board, 'fan:front1') });
    expect(says(s, 'cpu')).toMatchObject({ cause: 'fan-out', fix: { do: 'look', id: 'seat.fan:front1' } });
    expect(gain(s, 'cpu')).toBeLessThan(-1);
  });

  it('no fan: a mount of the radiator is empty', () => {
    const s = warm(tower(...BASE, 'cooler2', ['rad1', 'rad-front'], ...FRONT.slice(0, 2)));
    expect(says(s, 'cpu')).toMatchObject({ cause: 'no-fan', fix: shop('fan140', 'front2') });
    expect(gain(s, 'cpu')).toBeLessThan(-1);
  });

  it('no radiator: the loop has none', () => {
    const s = warm(tower(...LOOP));
    expect(says(s, 'cpu')).toMatchObject({ cause: 'no-radiator', fix: shop('rad1', 'rad-front') });
    expect(gain(s, 'cpu')).toBeLessThan(-10);
  });

  it('heatsink: the stock one gives way to the tower', () => {
    const s = warm(tower(...BASE, 'cooler0', ['fan92', 'cooler0.fan0'], ...FRONT));
    expect(says(s, 'cpu')).toStrictEqual({ cause: 'sink', best: false, fix: shop('cooler1', 'cooler0') });
  });

  it('heatsink: its fan is not there, or not plugged in', () => {
    const bare = warm(tower(...BASE, 'cooler1', ...FRONT)),
      board = tower(...BASE, 'cooler1', ['fan120', 'cooler0.fan0'], ...FRONT),
      loose = warm(board, { cables: without(board, 'cpufan') });
    expect(says(bare, 'cpu')).toMatchObject({ cause: 'no-fan', fix: shop('fan120', 'cooler0.fan0') });
    expect(gain(bare, 'cpu')).toBeLessThan(-5);
    expect(says(loose, 'cpu')).toMatchObject({ cause: 'fan-out', fix: { do: 'look', id: 'seat.cpufan' } });
    expect(gain(loose, 'cpu')).toBeLessThan(-5);
  });

  it('air: the memory sits in warm air, and a fan that draws it out helps', () => {
    const s = warm(tower(...LOOP, ['rad1', 'rad-front'])),
      said = says(s, 'ram');
    expect(said).toMatchObject({ cause: 'air', best: false, fix: { do: 'shop', id: 'fan140' } });
    expect(must(said.fix).slot).toMatch(/^(?:rear|top)/u);
    expect(gain(s, 'ram')).toBeLessThan(-3);
  });

  it('air: a case fan that is fitted and not plugged in comes before a new one', () => {
    const board = tower(...LOOP, ['rad1', 'rad-front'], ['fan140', 'rear']),
      s = warm(board, { cables: without(board, 'fan:rear') });
    expect(says(s, 'ram')).toMatchObject({ cause: 'fan-out', fix: { do: 'look', id: 'seat.fan:rear' } });
    expect(gain(s, 'ram')).toBeLessThan(-3);
  });

  it('regulator: its heatsink', () => {
    const s = warm(tower(...LOOP.filter((x) => x !== 'vsink1'), ['rad1', 'rad-front'], ['fan140', 'rear']));
    expect(says(s, 'vrm')).toMatchObject({ cause: 'sink', best: false, fix: { do: 'shop', slot: 'vrm-sink0' } });
    expect(gain(s, 'vrm')).toBeLessThan(-1);
  });

  it('card: short of air a fan helps, in good air only a lower clock', () => {
    const cards: (string | [string, string])[] = [...LOOP, 'gpu2', ['rad1', 'rad-front']],
      poor = warm(tower(...cards)),
      good = { ...poor, air: { ...poor.air, cards: { flow: 1, riseC: 3 } } };
    expect(says(poor, 'gpu')).toMatchObject({ cause: 'air', fix: { do: 'shop', id: 'fan140' } });
    expect(gain(poor, 'gpu')).toBeLessThan(0);
    expect(says(good, 'gpu')).toMatchObject({ cause: 'card', best: true, fix: { do: 'clock' } });
  });

  it('AI card: the same rule', () => {
    const s = warm(tower(...LOOP, 'npu2', ['rad1', 'rad-front']));
    expect(says(s, 'npu')).toMatchObject({ cause: 'air', fix: { do: 'shop' } });
    expect(gain(s, 'npu')).toBeLessThan(0);
  });

  it('room: warm air comes in, and in a room of the normal temperature the part is fine', () => {
    const board = tower(...MILD, ['rad3', 'rad-front']),
      fine = warm(board),
      hot = (airCon: boolean): HeatIn => warm(board, { airC: 25 + (62 - partIn(fine, 'cpu').tempC), airCon });
    expect(partIn(fine, 'cpu').tone).toBe('ok');
    expect(partIn(hot(false), 'cpu').tone).toBe('warn');
    expect(says(hot(false), 'cpu')).toMatchObject({ cause: 'room', fix: { do: 'shop', id: 'aircon1' } });
    expect(says(hot(true), 'cpu')).toMatchObject({ cause: 'room', fix: { do: 'room' } });
  });

  it('room: a machine that is too hot in any room gets the advice for its own weak step', () => {
    const s = warm(tower(...LOOP, ['rad1', 'rad-front']), { airC: 30 });
    expect(says(s, 'cpu').cause).toBe('radiator');
  });
});

describe('the advice for a server', () => {
  const FANS = [0, 1, 2, 3, 4].map((k): [string, string] => ['fan80s', `fan-bay${k}`]),
    KIT = ['cpus1', 'cpus1', 'heats1', 'heats1', 'psus3', 'psus3', 'ram3'];

  it('heatsink: the next one for the socket of the hot processor', () => {
    const s = warm(server(...KIT, ...FANS));
    expect(isServer(s.board)).toBe(true);
    expect(says(s, 'cpu')).toStrictEqual({ cause: 'sink', best: false, fix: shop('heats2', 'heatsink-s0') });
    expect(gain(s, 'cpu')).toBeLessThan(0);
  });

  it('dead fan: it comes before a new part', () => {
    const board = server(...KIT, ...FANS),
      fan = must(board.devices.find((d) => d.slot === 'fan-bay2'));
    fan.burnt = true;
    expect(says(warm(board), 'cpu')).toMatchObject({ cause: 'fan-dead', fix: { do: 'look', id: fan.id } });
  });

  it('air: the memory behind the processors gets it from stronger fans', () => {
    const s = warm(server(...KIT, ...FANS)),
      hot = { ...s, air: { ...s.air, north: { flow: 1, riseC: 30 } } };
    expect(says(hot, 'ram')).toMatchObject({ cause: 'air', fix: { do: 'shop', id: 'fan80h' } });
  });
});

describe('the machine as a whole', () => {
  const board = tower(...MILD, ['rad3', 'rad-front'], ['fan140', 'rear'], ['fan140', 'top0'], ['fan140', 'top1']),
    cool = warm(board);

  it('says nothing when no part is near its limit and all is plugged in', () => {
    expect(machineHeat(cool)).toMatchObject({ tone: 'ok', advice: null });
  });

  it('supply: it gives less than the parts ask for, and a bigger one helps', () => {
    const small = { ...cool, psuFactor: 0.8 };
    expect(adviceOf(small, null)).toMatchObject({
      cause: 'supply',
      best: false,
      fix: { do: 'shop', slot: 'atx-plus0' },
    });
  });

  it('names a loose fan before a part feels it', () => {
    expect(machineHeat({ ...cool, cables: without(board, 'fan:rear') })?.advice).toMatchObject({ cause: 'fan-out' });
  });

  it('gives whole degrees: the short account changes only when a number on the screen does', () => {
    const heat = must(machineHeat(cool));
    expect(heat.tempC).toBe(Math.round(heat.tempC));
  });
});

describe('the number that goes with the advice', () => {
  it('is where the model settles with the new part', () => {
    const s = warm(tower(...LOOP, ['rad1', 'rad-front'])),
      after = warm(tower(...LOOP, ['rad2', 'rad-front'])),
      told = afterFix(s, partIn(s, 'cpu'), must(says(s, 'cpu').fix));
    expect(told).toBe(Math.round(partIn(after, 'cpu').tempC));
  });

  it('stays out where the model cannot say, and where the fix brings nothing', () => {
    const s = warm(tower(...LOOP, ['rad1', 'rad-front']));
    expect(afterFix(s, partIn(s, 'cpu'), { do: 'clock', id: 'x' })).toBeNull();
    expect(afterFix(s, partIn(s, 'cpu'), { do: 'shop', id: 'rad1', slot: 'rad-front' })).toBeNull();
  });
});
