// A graphics card: how many of its lanes do work while a kernel runs.

import { fmtNum } from '@/core/ui/logicFormat';
import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { LaunchTotals } from './launchTotals';
import { alone, stateOf } from './machine';
import { mainIn, metric, percentMetric, ratioMetric } from './metric';
import type { PerfMetric, PerfReading } from './types';
import { CounterWindow } from './window';

/** Steps in the window of the launch rate: one launch can take four minutes, so the few seconds of the other rates would read 0 or 12 a minute. */
const LAUNCH_STEPS = 600;

/** What a card's reading keeps between snapshots. */
export interface GpuMemory {
  w: CounterWindow;
  launches: CounterWindow;
  totals: LaunchTotals;
}

export const newGpuMemory = (): GpuMemory => ({
  w: new CounterWindow(),
  launches: new CounterWindow(LAUNCH_STEPS),
  totals: new LaunchTotals(),
});

/** The launches a minute, or none until a launch was seen. */
function launchRate(w: CounterWindow): PerfMetric[] {
  const n = w.rate('launches') * 60;
  return n > 0
    ? [metric({ key: 'launches', label: 'Launches', value: n, unit: '/min', text: `${fmtNum(n, 1)}/min` })]
    : [];
}

const details = ({ w, launches }: GpuMemory): PerfMetric[] => [
  percentMetric('running', 'Kernel running', w.share('running')),
  ...ratioMetric('conflicts', 'Memory conflicts', [w.grew('conflicts'), w.grew('cycles')]),
  ...launchRate(launches),
];

/** A card's reading; it feeds its window itself. While the machine is off the snapshot has no insides of the card, so there is nothing to feed. */
export function gpuReading(s: Snapshot, d: DeviceSnap, memory: GpuMemory): PerfReading {
  const { w, launches, totals } = memory;
  const g = s.gpus?.find((x) => x.slot === d.slot);
  if (g) {
    const running = g.phase !== 'idle';
    launches.push({ tick: s.baseTick, counts: { launches: g.launches } });
    w.push({
      tick: s.baseTick,
      counts: { ...totals.take(g), launches: g.launches },
      flags: { running, awaited: running && alone(s) },
    });
  } else {
    w.clear();
    launches.clear();
  }
  const busy = w.share('running') > 0 || w.grew('launches') > 0;
  const state = stateOf({ powered: s.powered, burnt: d.burnt, busy }, w);
  const lanes = w.grew('slots') > 0 ? w.grew('used') / w.grew('slots') : 0;
  return {
    id: d.id,
    kind: 'gpu',
    name: d.name,
    deviceIds: [d.id],
    state,
    main: mainIn(state, percentMetric('lanes', 'Lanes busy', lanes)),
    details: state === 'active' ? details(memory) : [],
    strain: w.share('awaited'),
  };
}
