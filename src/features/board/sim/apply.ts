// Wiring: apply a Board (and its thermal state) to a Machine.

import { createEngine } from '../../cpu/sim/engines';
import type * as enginesTypes from '../../cpu/sim/engines';
import { DRIVE_BAYS, GPU_PORTS, KERNEL_SECONDARY, NPU_PORTS, STORAGE_PORTS } from '@/core/sim/memmap';
import type { Machine, MachineConfig } from '@/core/sim/machine';
import type { Rate } from '@/core/sim/hw/clock';
import { findDevices, isServer, partsOf, specOfDevice } from './board';
import type * as boardTypes from './board';
import { dramConfig } from './dramConfig';
import { requireDefined } from './requireDefined';
import { socketMems } from './socketMems';
import { cpuShape, reachableRamBytes, socketCpus, sticksBySocket } from './sockets';
import type { ThermalModel } from './thermal';

const CLOCK_SCALE = 100;
/** Cycles a graphics card or an NPU runs per clock unit and base tick (a CPU runs 36, `cpuCyclesPerClock`): with fewer, one picture holds the PC for minutes. */
const CARD_CYCLES = 12;

/** Clock in ticks per base tick -> integer Rate (resolution 0.01). */
export function clockToRate(clock: number): Rate {
  return { mul: Math.max(0, Math.round(clock * CLOCK_SCALE)), div: CLOCK_SCALE };
}

function working(
  board: boardTypes.Board,
  kind: 'cpu' | 'ram' | 'display' | 'tpm' | 'helper',
): boardTypes.InstalledDevice[] {
  if (kind === 'cpu') {
    return socketCpus(board);
  }
  return findDevices(board, kind).filter((d) => d.burnt !== true);
}

/** The working part of a kind in one slot. */
function workingAt(
  board: boardTypes.Board,
  slot: string,
  kind: 'storage' | 'gpu' | 'npu',
): boardTypes.InstalledDevice | undefined {
  const part = partsOf(board).at(slot);
  return part?.spec.kind === kind && part.dev.burnt !== true ? part.dev : undefined;
}

/** Effective clock: the thermal model's value if given, else the requested clock. */
function clockOf(d: boardTypes.InstalledDevice, thermal?: ThermalModel): number {
  if (thermal) {
    return thermal.effectiveClock(d.id);
  }
  return d.clock ?? 0;
}

/** Construction-time machine settings from the board: total RAM, initial rates, display latency. */
export function machineConfigFor(board: boardTypes.Board, seed?: number): MachineConfig {
  const ram = reachableRamBytes(board);
  const [disp] = working(board, 'display');
  const cfg: MachineConfig = {};
  if (seed !== undefined) {
    cfg.seed = seed;
  }
  if (ram > 0) {
    cfg.ramSize = ram;
  }
  const [cpu] = working(board, 'cpu');
  cfg.cpuRate = clockToRate(cpu?.clock ?? 0);
  cfg.displayRate = clockToRate(disp?.clock ?? 0);
  cfg.displayLatency = disp ? specOfDevice(disp, 'display').writeLatency : 0;
  return cfg;
}

/** Storage ports: one clock domain per storage slot, driven by the drive installed there (0 when empty or burnt). */
function driveRates(board: boardTypes.Board, machine: Machine, thermal?: ThermalModel): void {
  for (const slot of isServer(board) ? DRIVE_BAYS : STORAGE_PORTS) {
    if (!machine.clock.hasDomain(slot)) {
      continue;
    }
    const d = workingAt(board, slot, 'storage');
    machine.clock.setRate(slot, clockToRate(d ? clockOf(d, thermal) : 0));
  }
}

/**
 * Set the "cpu", "display" (and "ram", if the machine has such a domain) clock rates. Call after each
 * ThermalModel.step so throttled/browned-out rates take effect. Without `thermal`, requested clocks are used.
 * A missing or burnt device gets rate 0.
 */
export function applyRates(board: boardTypes.Board, machine: Machine, thermal?: ThermalModel): void {
  const set = (name: string, kind: 'cpu' | 'ram' | 'display'): void => {
    if (!machine.clock.hasDomain(name)) {
      return;
    }
    // two processors run on one clock, the slower one's
    const parts = kind === 'cpu' ? socketCpus(board) : working(board, kind).slice(0, 1),
      clocks = parts.map((d) => clockOf(d, thermal)),
      slowest = clocks.length > 0 ? Math.min(...clocks) : 0;
    machine.clock.setRate(name, clockToRate(slowest));
  };
  set('cpu', 'cpu');
  set('display', 'display');
  set('ram', 'ram');
  if (isServer(board)) {
    machine.clock.setRate('display', clockToRate(1)); // (no monitor: the management controller takes what the machine prints)
  }
  driveRates(board, machine, thermal);
  // NPU cards: the port npuK follows the card in slot pcieK.
  for (const [k, port] of NPU_PORTS.entries()) {
    if (!machine.clock.hasDomain(port)) {
      continue;
    }
    const d = workingAt(board, `pcie${k}`, 'npu');
    machine.clock.setRate(port, clockToRate(d ? clockOf(d, thermal) * CARD_CYCLES : 0));
  }
  // The TPM runs on one fixed slow clock while a module is installed (no overclock).
  if (machine.clock.hasDomain('tpm')) {
    machine.clock.setRate('tpm', clockToRate(working(board, 'tpm').length > 0 ? 1 : 0));
  }
  // The maths coprocessor runs on the CPU's clock.
  if (machine.clock.hasDomain('helper')) {
    const [cpu] = working(board, 'cpu');
    const fpu = working(board, 'helper').some((d) => specOfDevice(d, 'helper').fpu !== undefined);
    machine.clock.setRate('helper', clockToRate(cpu && fpu ? clockOf(cpu, thermal) : 0));
  }
  // GPU cards: one clock domain per PCIe slot, driven by the card installed there.
  for (const slot of GPU_PORTS) {
    if (!machine.clock.hasDomain(slot)) {
      continue;
    }
    const d = workingAt(board, slot, 'gpu');
    machine.clock.setRate(slot, clockToRate(d ? clockOf(d, thermal) * CARD_CYCLES : 0));
  }
}

/**
 * Engine config for the installed CPU, with the cache miss penalty taken from the RAM: the RAM's access
 * latency (RAM ticks) converted to CPU cycles by the requested clock ratio (the slowest stick counts). Null if there is no working CPU.
 */
export function engineConfigFor(board: boardTypes.Board): enginesTypes.EngineConfig | null {
  const [cpuDev] = socketCpus(board);
  if (!cpuDev) {
    return null;
  }
  const cpu = specOfDevice(cpuDev, 'cpu');
  const cfg: enginesTypes.EngineConfig = { ...cpu.engine };
  if (cfg.kind === 'ooo' && (cpu.threads ?? 1) > 1) {
    cfg.threads = cpu.threads ?? 1; // the out-of-order core holds its threads in the pipeline together
  }
  // Several sticks run at the speed of the slowest one: the miss penalty comes from the stick that costs most cycles.
  const cpuClock = cpuDev.clock ?? cpu.clock.base;
  const bySocket = sticksBySocket(board).map((ds) =>
    ds.map((d) => {
      const ram = specOfDevice(d, 'ram');
      return { ram, penalty: Math.ceil(ram.latency * (cpuClock / (d.clock ?? ram.clock.base))) };
    }),
  );
  const sticks = bySocket.flat();
  if (sticks.length > 0 && cfg.kind !== 'ref') {
    cfg.missPenalty = Math.max(1, ...sticks.map((s) => s.penalty));
    if (cfg.kind !== 'unpipelined') {
      // two processors have the same settings: as many channels as the one with fewer sticks (one with none has the other's)
      const least = bySocket.filter((s) => s.length > 0).toSorted((a, b) => a.length - b.length)[0] ?? sticks;
      cfg.dram = dramConfig(sticks, least, cpu.memory ?? { channels: 1, policy: 'open' });
    }
  }
  // A cache module in the helper slot answers before the sticks do; its time is its own, so a faster CPU waits more of its cycles for it.
  const [cache] = working(board, 'helper').map((d) => specOfDevice(d, 'helper').cache);
  if (cache && cfg.kind !== 'ref') {
    cfg.module = { lines: cache.lines, ways: cache.ways, penalty: Math.ceil(cache.latency * cpuClock) };
  }
  return cfg;
}

/**
 * Build the board's engine and attach it with the program. Only call between requests (caches go cold). A multicore CPU gets one engine per core, all on
 * the first engine's L2 and DRAM: core 0 runs the program, the others start parked with their interrupt vector at the kernel's secondary entry (what a
 * multicore OS wakes with an IPI; under the key loader or the first OS they stay asleep).
 */
export function applyEngine(board: boardTypes.Board, machine: Machine, program: Uint32Array): boolean {
  const cfg = engineConfigFor(board);
  if (!cfg) {
    return false;
  }
  const shape = cpuShape(board),
    spec = specOfDevice(requireDefined(socketCpus(board)[0], 'working CPU'), 'cpu');
  // the MMU the CPU has (none: the unit cannot be switched on and the paged OS will not boot)
  machine.mmu.configure(spec.mmu?.tlb ?? 0);
  const first = createEngine(cfg);
  const cores = first.memSystem ? shape.cores : 1; // an engine without a memory system (the reference, the unpipelined one) cannot share one
  const threads = cfg.kind === 'inorder' || cfg.kind === 'ooo' ? shape.threads : 1; // the in-order engine switches threads on a miss, the out-of-order one runs them together
  machine.mem = cores > 1 ? requireDefined(first.memSystem, 'memory system') : null;
  machine.second = null;
  if (shape.sockets > 1) {
    const [near, far] = socketMems(board, cfg);
    machine.mem = near;
    machine.second = { mem: far, from: shape.perSocket };
  }
  machine.setCores(cores * threads); // after the memory system is set: it switches the shared L2 on
  machine.attach(first, program);
  for (let k = 1; k < cores; k++) {
    machine.attachCore(k, createEngine(cfg), { program: new Uint32Array(0) });
    machine.parkCore(k, KERNEL_SECONDARY);
  }
  // The logical cores come in turn: the first thread of every hardware core, then the second of each, so a kernel that uses the first few runs them on different cores.
  for (let t = 1; t < threads; t++) {
    for (let h = 0; h < cores; h++) {
      machine.attachThread(h + t * cores, h);
      machine.parkCore(h + t * cores, KERNEL_SECONDARY);
    }
  }
  return true;
}
