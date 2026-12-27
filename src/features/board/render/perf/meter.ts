// The Performance overlay's model: feed it each snapshot and it gives one reading for each installed part. Pure (no DOM, no Three, no signals).

import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { cpuReading, pushCpu } from './cpuReading';
import { driveReading } from './driveReading';
import { gpuReading, newGpuMemory } from './gpuReading';
import type * as gpuTypes from './gpuReading';
import { helperReading } from './helperReading';
import { nicReading } from './nicReading';
import { ramReading } from './ramReading';
import type { PerfReading } from './types';
import { CounterWindow } from './window';

/** The network ports: every card, and the motherboard's jack when it has one and the cable is not in a card. */
function portsOf(s: Snapshot): (DeviceSnap | null)[] {
  const jack = s.board.features.ethernetMbps > 0 && s.net.port.kind !== 'nic';
  return [...s.devices.filter((d) => d.kind === 'nic'), ...(jack ? [null] : [])];
}

/**
 * Turns snapshots into readings. The rates are per second of game time over the last few snapshots (`CounterWindow`), so they are right at every game speed, and
 * a paused game keeps them. A load, a power-off or a reset is seen in the counters; `reset` is there for a new game that would look like the old one.
 */
export class PerfMeter {
  private readonly windows = new Map<string, CounterWindow>();
  private readonly cards = new Map<string, gpuTypes.GpuMemory>();

  feed(s: Snapshot): PerfReading[] {
    const cpu = this.window('cpu');
    pushCpu(s, cpu);
    return [
      ...cpuReading(s, cpu),
      ...ramReading(s, cpu),
      ...s.devices.filter((d) => d.kind === 'helper').map((d) => helperReading(s, d, this.window(d.id))),
      // (the drives of a set show their share of it; the set itself is no part)
      ...s.storage.filter((d) => !d.members).map((d) => driveReading(s, d, this.window(d.deviceId))),
      ...s.devices.filter((d) => d.kind === 'gpu').map((d) => gpuReading(s, d, this.card(d.id))),
      ...portsOf(s).map((d) => nicReading(s, d, this.window(d?.id ?? 'lan'))),
    ];
  }

  reset(): void {
    this.windows.clear();
    this.cards.clear();
  }

  private window(id: string): CounterWindow {
    const w = this.windows.get(id) ?? new CounterWindow();
    this.windows.set(id, w);
    return w;
  }

  private card(id: string): gpuTypes.GpuMemory {
    const c = this.cards.get(id) ?? newGpuMemory();
    this.cards.set(id, c);
    return c;
  }
}
