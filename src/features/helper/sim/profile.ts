// What a helper module gives, measured: a memory job and a maths job run on the real engine of a mid-range CPU, with the module and without. The shop shows the
// two speed-ups, so the choice between the cache and the coprocessor reads in numbers (as cpuprofile.ts does for the CPUs).

import { createEngine } from '@/features/cpu/sim/engines';
import type * as enginesTypes from '@/features/cpu/sim/engines';
import { Machine } from '@/core/sim/machine';
import { DEVICE_SPECS } from '@/features/board/sim/specs';
import type * as specTypes from '@/features/board/sim/specs';
import { engineConfigFor } from '@/features/board/sim/apply';
import { generate } from '@/features/jobs/sim/gen';
import { FpuPort } from './fpu';

/** How many times faster than without the module. */
export interface HelperProfile {
  memory: number;
  maths: number;
}

const MEMORY_JOB = { template: 'mem.chase', scale: 4 } as const;
const MATHS_JOB = { template: 'cli.wave', scale: 1 } as const;
const MAX_CYCLES = 400_000;
/** The machine the test runs on: a pipelined CPU and two sticks of DDR3, what a player has when the helper slot arrives. */
const BENCH = { cpu: 'cpu1', ram: 'ram1b' } as const;

const fit = (spec: string, slot: string) => {
  const clock = DEVICE_SPECS[spec]?.clock?.base;
  return { id: slot, spec, slot, ...(clock === undefined ? {} : { clock }) };
};

function benchConfig(helper: string | null): enginesTypes.EngineConfig {
  const cfg = engineConfigFor({
    tier: 2,
    caseTier: 2,
    nextId: 1,
    devices: [
      fit(BENCH.cpu, 'cpu'),
      fit(BENCH.ram, 'dimm0'),
      fit(BENCH.ram, 'dimm1'),
      ...(helper === null ? [] : [fit(helper, 'helper0')]),
    ],
  });
  if (!cfg) {
    throw new Error('helper bench: no engine');
  }
  return cfg;
}

function cycles(job: typeof MEMORY_JOB | typeof MATHS_JOB, spec: specTypes.HelperSpec | null): number {
  const m = new Machine({ ramSize: 128 * 1024 });
  const fpu = new FpuPort(m.bus);
  m.addDevice(fpu);
  fpu.configure(spec?.fpu ?? null);
  m.clock.setRate(fpu.name, { mul: 1, div: 1 });
  const engine = createEngine(benchConfig(spec?.id ?? null));
  m.attach(engine, generate(job.template, 7, { scale: job.scale, fpu: spec?.fpu !== undefined }).program);
  let n = 0;
  while (!engine.halted && n < MAX_CYCLES) {
    m.advanceBaseTick();
    n++;
  }
  return n;
}

const memo = new Map<string, HelperProfile>();

/** The speed-ups of a helper module, to one decimal. Memoised. */
export function helperProfile(spec: specTypes.HelperSpec): HelperProfile {
  const hit = memo.get(spec.id);
  if (hit) {
    return hit;
  }
  const gain = (job: typeof MEMORY_JOB | typeof MATHS_JOB): number =>
    Math.round((10 * cycles(job, null)) / cycles(job, spec)) / 10;
  const out = { memory: gain(MEMORY_JOB), maths: gain(MATHS_JOB) };
  memo.set(spec.id, out);
  return out;
}
