// The bars of a processor (partStats.ts): the speed of one job, then what all its cores do together. `cpuProfile` measures one core, so without the second bar two
// processors with the same cores in another count look the same. A second thread on a core is a bar of its own and not in "All at once": measured with the machine full of
// jobs, it earns from 20 % less to 10 % more (docs/BRAND_CHOICE.md). It counts for a calculation that is cut into 4 or 8 threads.

import type { DeviceSpec } from '@/features/board/sim/specs';
import { cpuProfile } from '@/features/cpu/sim/cpuprofile';
import { must } from './pickerBase';
import type { Stat } from './pickerTypes';

type CpuSpec = DeviceSpec & { kind: 'cpu' };

const MORE = { unit: '', higherIsBetter: true } as const;
const round = (v: number): number => Math.round(v * 100) / 100;

/** Measured on the real engine (cpuprofile.ts): speed is the average of the three kinds of work, and each kind is a bar of
 * its own, so the branches of the CPU tree read as what they are good at. */
export function cpuStats(specId: string, spec: CpuSpec): Stat[] {
  const p = must(cpuProfile(specId), `cpu profile of ${specId}`),
    cores = spec.cores ?? 1,
    speed = (p.compute + p.memory + p.branchy) / 3;
  return [
    { ...MORE, key: 'speed', label: 'Speed of one job', icon: 'clock', value: round(speed) },
    { ...MORE, key: 'allcores', label: 'All at once', icon: 'layers', value: round(speed * cores) },
    { ...MORE, key: 'cores', label: 'Cores', icon: 'cpu', value: cores },
    { ...MORE, key: 'threads', label: 'Threads', icon: 'layers', value: cores * (spec.threads ?? 1) },
    { ...MORE, key: 'compute', label: 'Number crunching', icon: 'clock', value: p.compute },
    { ...MORE, key: 'memory', label: 'Big data', icon: 'memory', value: p.memory },
    { ...MORE, key: 'branchy', label: 'Branchy code', icon: 'clock', value: p.branchy },
    { ...MORE, key: 'tlb', label: 'Virtual memory (TLB)', icon: 'memory', value: spec.mmu?.tlb ?? 0 },
    { key: 'power', label: 'Power', icon: 'bolt', value: spec.loadW, unit: 'W', higherIsBetter: false },
  ];
}
