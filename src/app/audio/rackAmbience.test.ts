// The hum of the racks and the air conditioner (rackAmbience.ts), the breakers and the battery supply's beep, through the director with a fake sink.
import { describe, expect, it, vi } from 'vitest';
import type { AmbienceSink, LoopId } from './ambience';
import { createBatteryBeep } from './batteryBeep';
import * as directors from './director';
import { MIX } from './mixTokens';
import * as racks from './rackAmbience';

type RackLoad = racks.RackLoad;
const { coolerAt, rackLoad, serversAt } = racks;
const HUM = 'amb_rack_hum_loop',
  AIR = 'amb_aircon_loop',
  PC = 'amb_machine_hum_loop';
const NEAR = { racks: { half: 0, full: 0, rack3: 0 }, cooler: 0 };
const load = (o: Partial<RackLoad>): RackLoad => ({ racks: {}, cooling: null, server: false, ...o });
const levelOf = (on: RackLoad['racks'], ears = NEAR): number => serversAt({ racks: on }, ears)?.gainDb ?? -Infinity;
/** Six servers of the full rack, `m` metres from the ear. */
const sixAt = (m: number): number =>
  levelOf({ full: { on: 6, fan: 0.4 } }, { ...NEAR, racks: { ...NEAR.racks, full: m } });
const rateOf = (fan: number): number => serversAt({ racks: { half: { on: 1, fan } } }, NEAR)?.rate ?? Number.NaN;

describe('the level of the servers', () => {
  it('is none with no server on, and grows with their number and the speed of their fans', () => {
    expect(serversAt(load({}), NEAR)).toBeNull();
    const one = levelOf({ half: { on: 1, fan: 0.3 } });
    expect(levelOf({ half: { on: 1, fan: 1 } })).toBeGreaterThan(one + 3);
    expect(levelOf({ half: { on: 4, fan: 0.3 } })).toBeCloseTo(one + 2 * MIX.ambience[HUM].servers.doublingDb, 1);
    expect(levelOf({ half: { on: 4, fan: 0.3 }, full: { on: 8, fan: 0.3 } })).toBeGreaterThan(one + 4);
  });

  it('counts each rack, the later ones too', () => {
    const two = levelOf({ half: { on: 4, fan: 0.3 }, full: { on: 4, fan: 0.3 } });
    expect(
      levelOf({ half: { on: 4, fan: 0.3 }, full: { on: 4, fan: 0.3 }, rack3: { on: 4, fan: 0.3 } }),
    ).toBeGreaterThan(two + 1);
  });

  it('never goes over its limit: eight servers at full speed next to the ear', () => {
    expect(levelOf({ half: { on: 4, fan: 1 }, full: { on: 8, fan: 1 } })).toBeLessThanOrEqual(0);
  });

  it('is lower from the other side of the room, down to a floor', () => {
    expect(sixAt(1)).toBe(sixAt(0));
    expect(sixAt(4)).toBeCloseTo(sixAt(1) - 7, 1);
    expect(sixAt(40)).toBeCloseTo(sixAt(1) + MIX.ambience[HUM].servers.farthestDb, 1);
  });

  it('is higher in pitch as the fans run up, and the cooler as it works more', () => {
    expect(rateOf(1)).toBeGreaterThan(rateOf(0.2));
    expect(coolerAt(1, 1).gainDb).toBeGreaterThan(coolerAt(0, 1).gainDb);
  });
});

describe('what hums', () => {
  const machines = [
    { id: 1, powered: true },
    { id: 2, powered: true, rack: { id: 'half', unit: 3 } },
    { id: 3, powered: false, rack: { id: 'half', unit: 5 } },
    { id: 4, powered: true, rack: { id: 'full', unit: 3 } },
  ] as const;

  it('is each rack by its servers that run; one that the laptop cannot reach turns its fans at rest', () => {
    const got = rackLoad({}, machines, 4);
    const alone = { on: 1, fan: MIX.ambience[HUM].servers.restFan };
    expect(got.racks).toStrictEqual({ half: alone, full: alone });
    expect(got.server).toBe(true);
    expect(got.cooling).toBeNull();
    expect(rackLoad({}, machines, 1).server).toBe(false);
  });
});

/** The loops that play in a director, and the cues it played. */
function setup(): {
  d: ReturnType<typeof directors.createDirector>;
  on: Set<LoopId>;
  dips: Map<LoopId, number>;
  cues: string[];
  at: (s: number) => void;
} {
  const on = new Set<LoopId>(),
    dips = new Map<LoopId, number>(),
    cues: string[] = [];
  let now = 0;
  const d = directors.createDirector(
    {
      playCue: (id) => {
        cues.push(id);
      },
      setKeyPc: vi.fn<directors.CueSink['setKeyPc']>(),
      startLoop: (id) => {
        on.add(id);
      },
      stopLoop: (id) => {
        on.delete(id);
      },
      setLoop: vi.fn<AmbienceSink['setLoop']>(),
      dipLoop: (id, gainDb) => {
        dips.set(id, gainDb);
      },
    },
    () => now,
  );
  d.onScene('game');
  return {
    d,
    on,
    dips,
    cues,
    at: (s) => {
      now = s;
    },
  };
}
const RUNS = load({ racks: { half: { on: 2, fan: 0.4 } }, cooling: 0.5 });
const snap = (closed: boolean, mode: 'line' | 'battery' = 'line'): directors.DirectorSnap => ({
  log: [],
  level: { level: 14 },
  powered: true,
  devices: [],
  site: { power: { circuits: [{ id: 'room', owned: true, closed }], batteries: [{ mode, charge: 0.9 }] } },
});

describe('the director', () => {
  it('plays the loops while something runs, dips them with the clock and stops them in a studio and with the game', () => {
    const { d, on, dips } = setup();
    d.onRacks(load({}));
    expect(on.size).toBe(0);
    d.onRacks(RUNS);
    expect([...on].toSorted()).toStrictEqual([AIR, HUM]);
    d.onUi({ speed: 0, hold: null, crashed: false });
    expect(dips.get(HUM)).toBe(MIX.pause.ambienceGainDb[HUM]);
    d.onScene('build');
    expect(on.has(HUM)).toBe(false);
    d.onScene('game');
    expect(on.has(HUM)).toBe(true);
    d.reset();
    expect(on.size).toBe(0);
  });

  it('a server in view: its fans are the rack, and no PC hums', () => {
    const { d, on } = setup();
    d.onRacks(RUNS);
    d.onSnapshot(snap(true));
    expect(on.has(PC)).toBe(true);
    d.onRacks({ ...RUNS, server: true });
    d.onSnapshot(snap(true), 2);
    expect(on.has(PC)).toBe(false);
  });

  it('a breaker that lets go snaps once, and so does its lever; the first snapshot is silent', () => {
    const { d, cues } = setup();
    d.onSnapshot(snap(false));
    d.onSnapshot(snap(false));
    expect(cues).toStrictEqual([]);
    d.onSnapshot(snap(true));
    d.onSnapshot(snap(true));
    d.onSnapshot(snap(false));
    expect(cues).toStrictEqual(['breaker_set', 'breaker_trip']);
  });

  it('a battery supply on its cells beeps, seldom, by real time', () => {
    const { d, cues, at } = setup();
    for (let s = 0; s < 300; s++) {
      at(s);
      d.onSnapshot(snap(true, 'battery'));
    }
    expect(cues.filter((c) => c === 'battery_beep')).toHaveLength(8);
    d.onSnapshot(snap(true, 'line'));
    expect(cues).toHaveLength(8);
  });
});

describe('the beep of a battery supply', () => {
  it('comes more often with nearly empty cells', () => {
    const due = createBatteryBeep(),
      low = [{ mode: 'battery', charge: 0.05 }] as const;
    const beeps = Array.from({ length: 100 }, (_, s) => due(low, s)).filter(Boolean);
    expect(beeps).toHaveLength(Math.ceil(100 / MIX.batteryBeep.lowS));
  });
});
