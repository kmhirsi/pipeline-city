// The memory: the bytes that the caches fetched from it, against the most its bus can carry.
//
// The model counts the lines that a cache miss, an atomic or a page table walk fetched. A store writes through at no cost and with no counter, and the stream
// of instructions is free, so neither is in the number.

import { engineConfigFor } from '@/features/board/sim/apply';
import type { EngineConfig } from '@/features/cpu/sim/engines';
import type { Snapshot } from '@/worker/game/game';
import { stateOf, working } from './machine';
import { bytesText, mainIn, metric, percentMetric, ratioMetric } from './metric';
import { ramWait } from './stalls';
import type { PerfMetric, PerfReading } from './types';
import type { CounterWindow } from './window';

/** Bytes in a cache line, when the engine does not say. */
const LINE_BYTES = 16;

/** The engine as the installed parts set it up: the memory's timing is in it, in processor cycles. */
function engineOf(s: Snapshot): EngineConfig | null {
  const devices = s.devices.map(({ id, spec, slot, burnt, requestedClock }) => ({
    id,
    spec,
    slot,
    burnt,
    ...(requestedClock === null ? {} : { clock: requestedClock }),
  }));
  return engineConfigFor({ tier: s.boardTier, caseTier: s.caseTier, nextId: 1, devices });
}

const lineOf = (e: EngineConfig): number => (e.kind === 'ref' ? LINE_BYTES : (e.cacheLineBytes ?? LINE_BYTES));

/** The most bytes the memory gives in a processor cycle: a line for each burst and the gap before it, on every channel (`Dram.access`). Without a DRAM model, a line for each miss penalty. */
function peakBytes(e: EngineConfig): number | null {
  if (e.kind === 'ref') {
    return null;
  }
  if (e.dram) {
    const { channels, burst, bankGroups, ccdS, ccdL } = e.dram;
    return (channels * lineOf(e)) / (burst + (bankGroups > 1 ? ccdS : ccdL));
  }
  return e.missPenalty === undefined ? null : lineOf(e) / e.missPenalty;
}

const rowsOf = (w: CounterWindow): number => w.grew('rowHits') + w.grew('rowEmpty') + w.grew('rowConflicts');

/** Bytes fetched in the window. The unpipelined engine has no DRAM model: every miss of its only cache that the cache module did not answer goes to the memory. */
const bytesOf = (w: CounterWindow, e: EngineConfig): number =>
  lineOf(e) * (e.kind === 'unpipelined' ? Math.max(0, w.grew('cacheMisses') - w.grew('moduleHits')) : rowsOf(w));

function details(s: Snapshot, w: CounterWindow, wait: number): PerfMetric[] {
  const filled = s.ram?.filled ?? [];
  const fixed = s.eccCorrected ?? 0;
  return [
    ...(working(s) && w.seconds > 0 ? [percentMetric('wait', 'Processor waits for it', wait)] : []),
    ...ratioMetric('rowHits', 'Row hits', [w.grew('rowHits'), rowsOf(w)]),
    ...ratioMetric('rowConflicts', 'Row conflicts', [w.grew('rowConflicts'), rowsOf(w)]),
    ...ratioMetric('used', 'In use', [filled.reduce((a, b) => a + b, 0), filled.length * 255]),
    metric({ key: 'fixed', label: 'Bits fixed', value: fixed, unit: 'bits', text: `${fixed}` }),
  ];
}

function mainOf(s: Snapshot, w: CounterWindow, e: EngineConfig): PerfMetric {
  const moved = w.seconds > 0 ? bytesOf(w, e) / w.seconds : 0;
  const peak = peakBytes(e);
  // only core 0's lines are counted: a processor with more cores moved this much or more
  const text = bytesText(moved);
  const partial = (s.cores?.stats?.length ?? 1) > 1;
  return metric({
    key: 'moved',
    label: 'Data moved',
    value: moved,
    limit: peak === null || w.rate('clock') === 0 ? null : peak * w.rate('clock'),
    unit: 'B/s',
    text: partial ? text.replace(' ', '+ ') : text,
  });
}

/** The reading of all the sticks, or none without a stick. `w`: the processor's window (`pushCpu`), whose counters hold the memory's. */
export function ramReading(s: Snapshot, w: CounterWindow): PerfReading[] {
  const sticks = s.devices.filter((d) => d.kind === 'ram');
  const [first] = sticks;
  if (!first) {
    return [];
  }
  const e = engineOf(s) ?? { kind: 'ref' };
  const wait = working(s) ? ramWait(w, e) : 0;
  const busy = bytesOf(w, e) > 0 && s.phase !== 'idle-os';
  const state = stateOf({ powered: s.powered, burnt: sticks.every((d) => d.burnt), busy }, w);
  return [
    {
      id: 'ram',
      kind: 'ram',
      name: sticks.length === 1 ? first.name : `${first.name} x${sticks.length}`,
      deviceIds: sticks.map((d) => d.id),
      state,
      main: mainIn(state, mainOf(s, w, e)),
      details: s.powered ? details(s, w, wait) : [],
      strain: wait,
    },
  ];
}
