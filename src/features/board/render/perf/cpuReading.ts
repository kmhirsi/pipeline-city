// The processor: instructions per cycle, and where its cycles go.

import { percent } from '@/core/ui/logicFormat';
import { getSpec } from '@/features/board/sim/specs';
import type * as specTypes from '@/features/board/sim/specs';
import { fmtFrames } from '@/features/network/render/plan/netmeter';
import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { stateOf, working } from './machine';
import { ipcText, mainIn, metric, percentMetric, ratioMetric } from './metric';
import { maxIpc, stallOf, timeOf } from './stalls';
import type { PerfMetric, PerfReading } from './types';
import type { CounterWindow } from './window';

/** The phases in which the processor only waits: the OS's idle loop spins at full speed, so its counters do not tell. */
const IDLE: ReadonlySet<Snapshot['phase']> = new Set(['idle-os', 'halted', 'mounting']);

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

function cpuSpecOf(d: DeviceSnap | undefined): specTypes.CpuSpec | null {
  const spec = d && getSpec(d.spec);
  return spec?.kind === 'cpu' ? spec : null;
}

/** The totals of each hardware core. The engine's own counters are core 0's: all there is with one core. */
function coreCounts(s: Snapshot): Record<string, number> {
  const one = { cycles: s.counters['cycles'] ?? 0, retired: s.counters['retired'] ?? 0, stalls: 0 };
  const pairs = (s.cores?.stats ?? [one]).flatMap((c, k) => [
    [`cycles.${k}`, c.cycles] as const,
    [`retired.${k}`, c.retired] as const,
    [`stalls.${k}`, c.stalls] as const,
  ]);
  return Object.fromEntries(pairs);
}

/** The reads that the cache module answered: they never reached the memory sticks. */
const moduleHits = (s: Snapshot): number => (s.helper?.kind === 'cache' ? s.helper.stats.hits : 0);

/** Feed the window that the processor and the memory share. */
export function pushCpu(s: Snapshot, w: CounterWindow): void {
  w.push(
    { tick: s.baseTick, counts: { ...s.counters, ...coreCounts(s), clock: s.cycle, moduleHits: moduleHits(s) } },
    s.phase,
  );
}

/** What each hardware core did in the window. */
interface Chip {
  spec: specTypes.CpuSpec;
  cycles: number[];
  retired: number[];
  stalls: number[];
}

/** The share of its cycles that the chip lost, and the top cause on core 0 (the only core with counters by cause). */
function stalled(w: CounterWindow, chip: Chip): PerfMetric {
  const first = stallOf(w, chip.spec.engine);
  const share = chip.cycles.length > 1 ? Math.min(1, sum(chip.stalls) / Math.max(1, sum(chip.cycles))) : first.share;
  const m = percentMetric('stalled', 'Stalled', share);
  return first.cause === null || percent(share) === 0 ? m : { ...m, text: `${m.text}, ${first.cause}` };
}

function coreMetrics({ cycles, retired }: Chip): PerfMetric[] {
  return cycles.map((n, k) => {
    const ipc = n > 0 ? (retired[k] ?? 0) / n : 0;
    return metric({ key: `core${k}`, label: `Core ${k}`, value: ipc, unit: 'IPC', text: ipcText(ipc) });
  });
}

function details(w: CounterWindow, chip: Chip): PerfMetric[] {
  const perSecond = sum(chip.retired) / Math.max(1, w.seconds);
  const hits = (name: string): readonly [number, number] => [
    w.grew(`${name}Hits`),
    w.grew(`${name}Hits`) + w.grew(`${name}Misses`),
  ];
  return [
    metric({
      key: 'instructions',
      label: 'Instructions',
      value: perSecond,
      unit: '/s',
      text: `${fmtFrames(perSecond)}/s`,
    }),
    stalled(w, chip),
    ...ratioMetric('branchMisses', 'Wrong branch guesses', [w.grew('branchMispredicts'), w.grew('branches')]),
    ...ratioMetric('dataCache', 'Data cache hits', hits('cache')),
    ...ratioMetric('codeCache', 'Instruction cache hits', hits('iCache')),
    ...ratioMetric('l2Cache', 'L2 cache hits', hits('l2')),
    ...(chip.cycles.length > 1 ? coreMetrics(chip) : []),
  ];
}

/** The processor's reading, or none without one. `w` is fed by `pushCpu`. */
export function cpuReading(s: Snapshot, w: CounterWindow): PerfReading[] {
  const d = s.devices.find((x) => x.kind === 'cpu');
  const spec = cpuSpecOf(d);
  if (!d || !spec) {
    return [];
  }
  const each = Array.from({ length: s.cores?.stats?.length ?? 1 }, (_, k) => k);
  const chip: Chip = {
    spec,
    cycles: each.map((k) => w.grew(`cycles.${k}`)),
    retired: each.map((k) => w.grew(`retired.${k}`)),
    stalls: each.map((k) => w.grew(`stalls.${k}`)),
  };
  // a parked core's cycles stand still, so the core that ran longest counts the cycles of the chip
  const cycles = Math.max(...chip.cycles);
  const ipc = cycles > 0 ? sum(chip.retired) / cycles : 0;
  const state = stateOf({ powered: s.powered, burnt: d.burnt, busy: cycles > 0 && !IDLE.has(s.phase) }, w);
  const limit = maxIpc(spec.engine) * (spec.cores ?? 1);
  const main = metric({
    key: 'ipc',
    label: 'Instructions a cycle',
    value: ipc,
    limit,
    unit: 'IPC',
    text: ipcText(ipc),
  });
  return [
    {
      id: d.id,
      kind: 'cpu',
      name: d.name,
      deviceIds: [d.id],
      state,
      main: mainIn(state, main),
      details: state === 'active' ? details(w, chip) : [],
      strain: state === 'active' && working(s) ? 1 : 0,
      time: state === 'active' ? timeOf(w, spec.engine) : [],
    },
  ];
}
