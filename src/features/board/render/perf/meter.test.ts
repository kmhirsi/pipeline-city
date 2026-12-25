import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { boardSnap, dev, snap } from '@/core/ui/testdata';
import type { Snapshot } from '@/worker/game/game';
import { PerfMeter } from './meter';
import type { PerfReading } from './types';

const CPU = dev({ id: 'cpu', spec: 'cpu2' });
const RAM = dev({ id: 'ram1', spec: 'ram2', kind: 'ram', name: 'DDR4', slot: 'dimm0' });
const NIC = dev({ id: 'nic', spec: 'nic1', kind: 'nic', name: 'Card', slot: 'pcie0' });
const GPU = dev({ id: 'gpu', spec: 'gpu1', kind: 'gpu', name: 'GPU', slot: 'pcie1' });

/** A powered machine that runs a program, `n` seconds in: 100 cycles a second, half of them with an instruction. */
const at = (n: number, o: Partial<Snapshot> = {}): Snapshot =>
  snap({
    powered: true,
    phase: 'running',
    baseTick: n,
    cycle: n * 100,
    devices: [CPU, RAM],
    counters: {
      cycles: n * 100,
      retired: n * 50,
      stallCache: n * 30,
      stallData: n * 20,
      rowHits: n * 3,
      rowConflicts: n,
    },
    ...o,
  });

/** The readings after a new meter took the snapshots. */
function feed(...snaps: Snapshot[]): PerfReading[] {
  const m = new PerfMeter();
  return snaps.map((s) => m.feed(s)).at(-1) ?? [];
}

const part = (readings: PerfReading[], id: string): PerfReading =>
  must(
    readings.find((r) => r.id === id),
    id,
  );
const text = (r: PerfReading, key: string): string | undefined => r.details.find((d) => d.key === key)?.text;

/** One line for each part after a new meter took the snapshots. */
const states = (...snaps: Snapshot[]): string[] => feed(...snaps).map((r) => `${r.id} ${r.state} ${r.main.text}`);

/** The counters of a core that finished `retired` instructions. */
const core = (cycles: number, retired: number) => ({
  cycles,
  retired,
  stalls: cycles - retired,
  l2Wait: 0,
  coherence: 0,
});

/** The same machine with two cores: the first does three times the work of the second. */
const dual = (n: number): Snapshot => {
  const stats = [core(n * 100, n * 60), core(n * 100, n * 20)];
  return at(n, { cores: { selected: 0, live: [], tiles: [], stats } });
};

describe('the processor and the memory', () => {
  it('reads the IPC, the bytes a second and the reason of the stalls', () => {
    const now = feed(at(0), at(1), at(2));
    const cpu = part(now, 'cpu');
    const ram = part(now, 'ram');
    expect(cpu.main).toStrictEqual({
      key: 'ipc',
      label: 'Instructions a cycle',
      value: 0.5,
      limit: 1,
      share: 0.5,
      unit: 'IPC',
      text: '0.50 IPC',
    });
    expect(text(cpu, 'stalled')).toBe('50%, waiting for memory');
    expect([ram.main.value, ram.strain, text(ram, 'rowHits')]).toStrictEqual([64, 0.3, '75%']);
  });

  it('shares out the time of the processor: the shares add up to all of it, and the RAM row is the wait for the RAM', () => {
    const readings = feed(at(1), at(2), at(3)),
      time = must(part(readings, 'cpu').time, 'time');
    const shares = Object.fromEntries(time.map((m) => [m.key, must(m.share, m.key)]));
    const all = Object.values(shares).reduce((a, b) => a + b, 0);
    expect(all).toBeCloseTo(1);
    expect(shares['time.working']).toBeCloseTo(0.5);
    expect(shares['time.ram']).toBeCloseTo(part(readings, 'ram').strain);
  });

  it('adds up the cores, and marks the memory number as a lower bound', () => {
    const now = feed(dual(0), dual(1));
    const cpu = part(now, 'cpu');
    expect([cpu.main.value, text(cpu, 'core1')]).toStrictEqual([0.8, '0.20 IPC']);
    expect(part(now, 'ram').main.text).toBe('64+ B/s');
  });
});

describe('the state of the parts', () => {
  it('has nothing to say from one snapshot', () => {
    expect(states(at(5))).toStrictEqual(['cpu measuring ...', 'ram measuring ...']);
  });

  it('is idle while the OS only waits, though its loop spins', () => {
    const o = { phase: 'idle-os' as const };
    expect(states(at(0, o), at(1, o))).toStrictEqual(['cpu idle idle', 'ram idle idle']);
  });

  it('is off without power, and measures again after a load', () => {
    const off = at(2, { powered: false, phase: 'off', cycle: 0, counters: {} });
    expect(states(at(0), at(1), off)).toStrictEqual(['cpu off off', 'ram off off']);
    expect(states(at(500), at(501), at(3))).toStrictEqual(['cpu measuring ...', 'ram measuring ...']);
  });

  it('says that a part burnt out, and that a card has no power', () => {
    const o = { powered: false, phase: 'off' as const, devices: [{ ...CPU, burnt: true }, GPU] };
    expect(states(at(0, o), at(1, o))).toStrictEqual(['cpu dead burnt out', 'gpu off off']);
  });

  it('keeps the numbers while the game is paused', () => {
    const paused = feed(at(0), at(1), at(1), at(1));
    expect(paused).toStrictEqual(feed(at(0), at(1)));
  });
});

/** The machine with the cable in its network card, after these frames. */
const wired = (n: number, rx: number, tx: number): Snapshot => {
  const net: Snapshot['net'] = {
    ...snap().net,
    port: { kind: 'nic', deviceId: 'nic', mbps: 1000 },
    bandwidth: { downMbps: 50, upMbps: 10, clients: 2, binding: 'isp' },
    frames: { rx, tx },
  };
  return at(n, { devices: [NIC], net });
};

describe('the network port', () => {
  it('takes the acknowledgements out of the frames', () => {
    // 1000 data frames down a second (12 Mbit) with 500 acknowledgements up
    const nic = part(feed(wired(0, 0, 0), wired(1, 1000, 500)), 'nic');
    expect([nic.state, nic.main.text, nic.main.limit]).toStrictEqual(['active', '12 Mbit/s', 50]);
    expect(text(nic, 'up')).toBe('0 Mbit/s');
  });

  it('shows the way that is nearer to its limit', () => {
    const { main } = part(feed(wired(0, 0, 0), wired(1, 250, 500)), 'nic');
    expect([main.key, main.share]).toStrictEqual(['up', 0.6]);
  });

  it('reads the jack on the board only while the cable is not in a card', () => {
    const bare = boardSnap();
    const board = { ...bare, features: { ...bare.features, ethernetMbps: 1000 } };
    const jack = { devices: [], board };
    expect(states(at(0, jack), at(1, jack))).toStrictEqual(['lan idle idle']);
    expect(states({ ...wired(0, 0, 0), board })).toStrictEqual(['nic measuring ...']);
  });
});
