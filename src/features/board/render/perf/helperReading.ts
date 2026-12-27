// The module in the helper slot beside the processor: how often the cache module had what the processor asked for, or how hard the maths chip works.

import { fmtNum } from '@/core/ui/logicFormat';
import { fmtFrames } from '@/features/network/render/plan/netmeter';
import { getSpec } from '@/features/board/sim/specs';
import type { CacheView } from '@/features/helper/sim/view';
import type { FpuView } from '@/features/helper/sim/fputypes';
import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { stateOf, working } from './machine';
import { mainIn, metric, percentMetric, shareOf } from './metric';
import type { PerfReading } from './types';
import type { CounterWindow } from './window';

/** What a module says, apart from the fields that both have. */
type Said = Pick<PerfReading, 'main' | 'details' | 'strain'> & { busy: boolean };

/** A module that is off or burnt has no view: its key alone says which of the two it is. */
function silent(d: DeviceSnap): Said {
  const spec = getSpec(d.spec),
    maths = spec?.kind === 'helper' && spec.fpu !== undefined;
  const main = metric({ key: maths ? 'sums' : 'hits', label: '', value: null, unit: '', text: '' });
  return { main, details: [], strain: 0, busy: false };
}

const SUMS = ['add', 'sub', 'mul', 'div'] as const;

function cacheSays(v: CacheView, w: CounterWindow): Said {
  const hits = w.grew('hits'),
    asked = hits + w.grew('misses'),
    rate = w.rate('hits') + w.rate('misses');
  return {
    main: percentMetric('hits', 'Found in the module', shareOf(hits, asked)),
    details: [
      metric({ key: 'asked', label: 'Reads', value: rate, unit: '/s', text: `${fmtFrames(rate)}/s` }),
      percentMetric('filled', 'In use', shareOf(v.filled, v.lines)),
    ],
    strain: 0,
    busy: asked > 0,
  };
}

function mathsSays(v: FpuView, w: CounterWindow): Said {
  const spent = SUMS.reduce((n, op) => n + w.grew(op) * v.cycles[op === 'sub' ? 'add' : op], 0),
    sums = SUMS.reduce((n, op) => n + w.rate(op), 0),
    clock = w.grew('clock');
  return {
    main: metric({ key: 'sums', label: 'Sums', value: sums, unit: 'sums/s', text: `${fmtNum(sums, 1)} sums/s` }),
    details: [
      percentMetric('busy', 'Busy', shareOf(spent, clock)),
      percentMetric('cpuWaits', 'Processor waits for it', shareOf(w.grew('waits'), clock)),
    ],
    strain: shareOf(w.grew('waits'), clock),
    busy: spent > 0,
  };
}

function saidBy(d: DeviceSnap, v: Snapshot['helper'], w: CounterWindow): Said {
  if (!v) {
    return silent(d);
  }
  return v.kind === 'fpu' ? mathsSays(v, w) : cacheSays(v, w);
}

/** The reading of the module, or none without one; it feeds the window `w` itself. */
export function helperReading(s: Snapshot, d: DeviceSnap, w: CounterWindow): PerfReading {
  const v = s.helper;
  if (v) {
    w.push({
      tick: s.baseTick,
      counts: v.kind === 'cache' ? { ...v.stats } : { ...v.ops, waits: v.waits, clock: s.cycle },
    });
  } else {
    w.clear();
  }
  const said = saidBy(d, v, w);
  const state = stateOf({ powered: s.powered, burnt: d.burnt, busy: said.busy }, w);
  return {
    id: d.id,
    kind: 'helper',
    name: d.name,
    deviceIds: [d.id],
    state,
    main: mainIn(state, said.main),
    details: state === 'active' ? said.details : [],
    strain: state === 'active' && working(s) ? said.strain : 0,
  };
}
