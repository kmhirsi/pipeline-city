// A server's parts run at one steady rate while its OS is up (docs/SERVER_RACK.md "A server's steady rate").
import { describe, expect, it } from 'vitest';
import { PchPhase } from '@/core/sim/memmap';
import { ECONOMY } from '@/features/economy/sim/economy';
import { serverRig } from '@/features/cpu/sim/multicore/serverkit';
import { SERVER_CPU_SPECS } from '@/features/board/sim/serverCpuSpecs';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';

const OS_PHASES = [PchPhase.OsIdle, PchPhase.OsIngest, PchPhase.OsRun, PchPhase.OsFlash];

/** The processor's rate in each phase of the OS, counted in the one of a program on a PC. */
function rates(g: Game): number[] {
  g.syncRates(false);
  const base = g.baseRates.get('cpu')?.mul ?? 0;
  return OS_PHASES.map((phase) => {
    g.pch.phase = phase;
    g.applyBoost();
    return g.machine.clock.getRate('cpu').mul / (base * ECONOMY.cpuCyclesPerClock);
  });
}

const server = (cpu: string, sockets: number): number[] => rates(serverRig({ cpu, sockets }));

describe('the steady rate of a server', () => {
  it('is the same whatever its kernel does', () => {
    const [idle, ...others] = server('cpus1', 1);
    expect(others).toStrictEqual([idle, idle, idle]);
  });

  it('is higher with each core, so the dearer processor and the second one give more work', () => {
    const steps = [server('cpus1', 1), server('cpus2', 1), server('cpus3', 1), server('cpus3', 2)].map((r) =>
      Math.min(...r),
    );
    expect(steps).toStrictEqual([...new Set(steps)].toSorted((a, b) => a - b));
    expect(new Set(SERVER_CPU_SPECS.map((s) => s.clock?.base)).size).toBe(1);
  });

  it('a PC keeps its rates: fast while the kernel works for itself, and one for a program', () => {
    const { firmwareBoost } = ECONOMY;
    expect(rates(rig('ssd1'))).toStrictEqual([firmwareBoost, firmwareBoost, 1, firmwareBoost]);
  });
});
