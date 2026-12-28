import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { Operator } from '@/features/economy/sim/operator';
import { Game } from '@/worker/game/game';
import type * as gameTypes from '@/worker/game/game';
import { econ, rig } from '@/worker/game/testkit';
import { BottleneckWatch } from './bottleneck';
import type * as bottleneckTypes from './bottleneck';
import { PerfMeter } from './meter';
import type { PerfReading } from './types';

/** Runs a real game with the bot at the controls: the parts it named, in order, each with the first reason (its percentages as N). */
function named(g: Game, ticks: number): { spec: string; reason: string }[] {
  const op = new Operator(g, 1);
  const meter = new PerfMeter();
  const watch = new BottleneckWatch();
  const seen = new Map<string, string>();
  for (let k = 0; k < ticks; k++) {
    g.advanceBaseTick();
    op.step();
    const s = g.snapshot();
    const b = watch.update(meter.feed(s), s);
    const reason = b?.reason ?? 'nothing';
    const id = b?.id ?? 'none';
    seen.set(id, seen.get(id) ?? reason);
  }
  const specs = new Map(g.board.devices.map((d) => [d.id, d.spec]));
  seen.delete('none');
  return [...seen].map(([id, reason]) => ({ spec: specs.get(id) ?? id, reason: reason.replaceAll(/\d+%/gu, 'N%') }));
}

describe('the bottleneck of a real machine', () => {
  it('is the memory when a fast processor scans through slow RAM', () => {
    const g = rig('ssd1', { os: false, cpu: 'cpu2', ram: 'ram0', keys: [{ template: 'cli.scan' }] });
    expect(named(g, 40)).toStrictEqual([{ spec: 'ram', reason: 'The processor waits for memory N% of the time.' }]);
  });

  it('is the drive when the OS reads the job from a hard disk', () => {
    // (a job of a key is read at the pace of the kernel: here the drive keeps its own, as for a job from the network)
    const g = rig('hdd0', { cpu: 'cpu2', keys: [{ template: 'cli.log' }], economy: { keyLoadBoosted: false } });
    expect(named(g, 30)).toStrictEqual([{ spec: 'hdd0', reason: 'The machine waits for this drive N% of the time.' }]);
  });

  it('is the processor when the program stays in its cache', () => {
    const g = new Game({ seed: 3, preassembled: true, economy: econ([{ template: 'cli.log' }]) });
    expect(named(g, 60)).toStrictEqual([
      { spec: 'cpu0', reason: 'The program keeps the processor busy N% of the time (stalled N%).' },
    ]);
  });
});

const reading = (kind: PerfReading['kind'], strain: number): PerfReading => {
  const main = { key: 'down', label: '', value: 45, limit: 50, share: 0.9, unit: '', text: '' };
  return { id: kind, kind, name: kind, deviceIds: [kind], state: 'active', main, details: [], strain };
};

/** The answers at the ticks from `from` on, for a memory that takes these shares of the processor's time. */
function answers(watch: BottleneckWatch, from: number, ram: readonly number[]): (string | null)[] {
  return ram.map((share, k) => {
    const s = snap({ powered: true, phase: 'running', baseTick: from + k });
    return watch.update([reading('cpu', 1), reading('ram', share)], s)?.id ?? null;
  });
}

const times = (n: number, v: number): number[] => Array.from({ length: n }, () => v);

describe('BottleneckWatch', () => {
  it('takes some seconds to name a part', () => {
    expect(answers(new BottleneckWatch(), 0, times(8, 0.9))).toStrictEqual([
      null,
      null,
      null,
      null,
      null,
      'ram',
      'ram',
      'ram',
    ]);
  });

  it('names nothing when three parts share the time', () => {
    const watch = new BottleneckWatch();
    const third = times(40, 0.34).map((share, k) => {
      const s = snap({ powered: true, phase: 'running', baseTick: k });
      return watch.update([reading('cpu', 1), reading('ram', share), reading('storage', share)], s);
    });
    expect(new Set(third)).toStrictEqual(new Set([null]));
  });

  it('does not flicker when the shares change places by a little', () => {
    const watch = new BottleneckWatch();
    answers(watch, 0, times(40, 0.55));
    const wobble = times(40, 0).map((_, k) => 0.5 + 0.06 * Math.sin(k));
    const said = answers(watch, 40, wobble);
    expect(new Set(said)).toStrictEqual(new Set(['ram']));
  });

  it('moves to another part that is clearly ahead', () => {
    const watch = new BottleneckWatch();
    answers(watch, 0, times(40, 0.9));
    expect(answers(watch, 40, times(20, 0.05)).at(-1)).toBe('cpu');
  });

  it('keeps its answer in a pause, and forgets it at a power-off or a load', () => {
    const watch = new BottleneckWatch();
    answers(watch, 100, times(40, 0.9));
    const on = snap({ powered: true, phase: 'running', baseTick: 139 });
    expect(watch.update([], on)?.id).toBe('ram');
    expect(watch.update([], { ...on, baseTick: 5 })).toBeNull();
    answers(watch, 6, times(40, 0.9));
    expect(watch.update([], { ...on, powered: false, baseTick: 46 })).toBeNull();
  });
});

const transfer = {
  jobId: 1,
  label: '',
  dir: 'down' as const,
  totalMB: 8,
  doneMB: 1,
  percent: 12,
  etaTicks: 9,
  persisted: false as const,
};

/** The answer after some seconds in which the OS only waits and a download fills 90% of the line. */
const idle = (o: Partial<gameTypes.Snapshot['net']>): bottleneckTypes.Bottleneck | null => {
  const watch = new BottleneckWatch();
  const base = snap().net;
  const net = {
    ...base,
    bandwidth: { downMbps: 50, upMbps: 10, clients: 1, binding: 'isp' as const },
    transfers: [transfer],
    ...o,
  };
  const all = times(20, 0).map((_, k) =>
    watch.update([reading('nic', 0)], snap({ powered: true, phase: 'idle-os', baseTick: k, net })),
  );
  return all.at(-1) ?? null;
};

describe('the network as the bottleneck', () => {
  it('is the piece that the sim says binds the line', () => {
    expect(idle({})).toStrictEqual({
      id: 'isp',
      reason: 'The machine waits for downloads, and the internet plan limits them to 50 Mbit/s.',
    });
  });

  it('is nothing without a transfer', () => {
    expect(idle({ transfers: [] })).toBeNull();
  });
});
