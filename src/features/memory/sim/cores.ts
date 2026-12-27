// What the die's tiles show of a machine with several cores: every logical core, each hardware core's pipeline and counters, and the link between two processors.
// `coresSnap` is a `Game` method (memory.ts exports it).

import { Counter } from '../../cpu/sim/engines';
import type * as enginesTypes from '../../cpu/sim/engines';
import { must } from '../../cpu/sim/must';
import type * as pipesnapTypes from '../../cpu/sim/pipesnap';
import type { Engine } from '@/core/sim/engine';
import type { Game } from '@/worker/game/game';
import type { MemSystem } from './memsys';
import { SocketMem } from './socketMem';

/** A CPU's engine: it has a pipeline view and stored state (the reference engine has neither). */
export const isPipeline = (e: Engine | null | undefined): e is enginesTypes.PipelineEngine =>
  e !== null && e !== undefined && 'view' in e && e.view !== undefined;

/** One hardware core's cumulative counters for the die's tiles (zeros without a view). */
function coreStatsOf(e: Engine): pipesnapTypes.CoreStats {
  if (!isPipeline(e)) {
    return { cycles: 0, retired: 0, stalls: 0, l2Wait: 0, coherence: 0 };
  }
  const { counters } = e.view;
  const count = (i: number): number => counters[i] ?? 0;
  const stalls =
    count(Counter.StallLoad) +
    count(Counter.StallData) +
    count(Counter.StallFlush) +
    count(Counter.StallStruct) +
    count(Counter.StallCache) +
    count(Counter.StallL2Port) +
    count(Counter.StallSwitch);
  return {
    cycles: count(Counter.Cycles),
    retired: count(Counter.Retired),
    stalls,
    l2Wait: count(Counter.StallL2Port),
    coherence: count(Counter.CoherenceMisses),
  };
}

/** What the link between two processors carried, from the second one's memory system; nothing on a machine with one processor. */
function socketsOf(mem: MemSystem | undefined): Pick<pipesnapTypes.CoresSnap, 'sockets'> {
  if (!(mem instanceof SocketMem)) {
    return {};
  }
  const { s, lines, drops } = mem.link;
  return { sockets: { homes: s.homes, lines: [...lines], drops: [...drops] } };
}

/** Every logical core for the die's tiles (null with one core): the hardware core's pipeline, whether the core sleeps, and the job thread on it. Every tile carries its trace and stored state, so the die runs each core live. */
export function coresSnap(this: Game): pipesnapTypes.CoresSnap | null {
  const { cores } = this.machine;
  if (cores.length < 2) {
    return null;
  }
  const { engines, hw } = this.hardwareOf();
  const sel = Math.min(this.viewCore, cores.length - 1);
  const run = this.runningOn(cores.length);
  const live: pipesnapTypes.CoreLive[] = cores.map((c, k) => {
    const { job, thread } = must(run[k], 'running context');
    return { core: k, hw: must(hw[k], 'hardware core'), parked: c.intc.parked, job, thread };
  });
  const tiles = engines.map((e) => (isPipeline(e) ? this.pipeSnap(e) : { width: 1, stages: [] }));
  const stats = engines.map((e) => coreStatsOf(e));
  return { selected: sel, live, tiles, stats, ...socketsOf(this.machine.second?.mem) };
}
