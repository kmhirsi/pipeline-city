// A drive: the bytes that it read and wrote, against what it can stream.

import type { Snapshot, StorageSnap } from '@/worker/game/game';
import { alone, boostOf, stateOf } from './machine';
import { bytesText, mainIn, metric, percentMetric } from './metric';
import type { PerfMetric, PerfReading } from './types';
import type { CounterWindow } from './window';

function details(d: StorageSnap, w: CounterWindow): PerfMetric[] {
  const rate = (key: string, label: string): PerfMetric =>
    metric({ key, label, value: w.rate(key), unit: 'B/s', text: bytesText(w.rate(key)) });
  const queue = { value: d.queued, limit: d.queueDepth, unit: 'requests', text: `${d.queued} of ${d.queueDepth}` };
  return [
    ...(w.seconds > 0 ? [rate('read', 'Read'), rate('written', 'Written')] : []),
    percentMetric('busy', 'Busy', w.share('busy')),
    metric({ key: 'queue', label: 'Queue', ...queue }),
    percentMetric('full', 'Full', d.capacityBytes > 0 ? d.usedBytes / d.capacityBytes : 0),
    percentMetric('wear', 'Worn', d.wearPct / 100),
  ];
}

/** A drive's reading; it feeds the window `w` itself. */
export function driveReading(s: Snapshot, d: StorageSnap, w: CounterWindow): PerfReading {
  w.push({
    tick: s.baseTick,
    counts: { read: d.bytesRead, written: d.bytesWritten, clock: s.cycle },
    flags: { busy: d.busy, awaited: d.busy && alone(s) },
  });
  const moved = w.rate('read') + w.rate('written');
  const state = stateOf({ powered: s.powered, burnt: d.burnt, busy: moved > 0 || w.share('busy') > 0 }, w);
  const main = metric({
    key: 'moved',
    label: 'Data moved',
    value: moved,
    // the firmware runs the drive's clock faster than its rating, and the limit goes with it
    limit: d.bytesPerSecond * boostOf(s, w),
    unit: 'B/s',
    // a slow disk can look for a block for 20 seconds before the first byte arrives
    text: moved > 0 ? bytesText(moved) : 'seeking',
  });
  return {
    id: d.deviceId,
    kind: 'storage',
    name: d.name,
    deviceIds: [d.deviceId],
    state,
    main: mainIn(state, main),
    details: details(d, w),
    strain: w.share('awaited'),
  };
}
