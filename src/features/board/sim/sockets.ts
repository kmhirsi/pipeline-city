// The processors that work together in one machine (docs: features/cpu/SOCKETS.md): one on a PC, up to two on a server board.

import { findDevices, specOfDevice } from './board';
import type * as boardTypes from './board';
import { workingCpus } from './boardPower';

/** The sockets a server board has at most. */
const MAX_SOCKETS = 2;

/** The working processors that run together, in the order of their sockets: the first one, and a second of the same model (another model stays off). */
export function socketCpus(board: boardTypes.Board): boardTypes.InstalledDevice[] {
  const cpus = workingCpus(board),
    model = cpus[0]?.spec;
  return cpus.filter((d) => d.spec === model).slice(0, MAX_SOCKETS);
}

/** Memory slots of one processor on a server board: `dimm0` to `dimm3` are the first one's. */
const DIMMS_EACH = 4;

/** The socket that a server's memory slot belongs to. */
const socketOfDimm = (slot: string): number => Math.floor(Number(slot.slice('dimm'.length)) / DIMMS_EACH);
const socketOfCpu = (slot: string): number => Number(slot.slice('socket-s'.length));

const inServer = (cpu: boardTypes.InstalledDevice): boolean => cpu.slot.startsWith('socket-s');

/** The working memory sticks that a working processor reaches, by processor in the order of `socketCpus`. A PC's one processor reaches them all; on a server the sticks of a socket with no processor are not used. */
export function sticksBySocket(board: boardTypes.Board): boardTypes.InstalledDevice[][] {
  const sticks = findDevices(board, 'ram').filter((d) => d.burnt !== true),
    cpus = socketCpus(board);
  if (!cpus.some((d) => inServer(d))) {
    return [sticks];
  }
  return cpus.map((c) => sticks.filter((d) => socketOfDimm(d.slot) === socketOfCpu(c.slot)));
}

/** The bytes of memory that the processors reach (without a processor: all there is). */
export const reachableRamBytes = (board: boardTypes.Board): number =>
  sticksBySocket(board)
    .flat()
    .reduce((n, d) => n + specOfDevice(d, 'ram').sizeBytes, 0);

export interface CpuShape {
  /** Processors that run. */
  sockets: number;
  /** Hardware cores of one processor, and threads of one core. */
  perSocket: number;
  threads: number;
  /** Hardware cores and logical cores of them all. */
  cores: number;
  logical: number;
  /** The first so many logical cores run a program at a good speed: all of them when both threads are in the pipeline at once, only the first threads when a thread waits for the misses of the other. */
  good: number;
  /** They are server processors, in a server's sockets. */
  server: boolean;
}

/** The cores of the machine: one of each when there is no processor. */
export function cpuShape(board: boardTypes.Board): CpuShape {
  const cpus = socketCpus(board),
    [first] = cpus;
  if (!first) {
    return { sockets: 1, perSocket: 1, threads: 1, cores: 1, logical: 1, good: 1, server: false };
  }
  const spec = specOfDevice(first, 'cpu'),
    perSocket = spec.cores ?? 1,
    threads = spec.threads ?? 1,
    cores = perSocket * cpus.length,
    logical = cores * threads,
    good = spec.engine.kind === 'ooo' ? logical : cores;
  return { sockets: cpus.length, perSocket, threads, cores, logical, good, server: inServer(first) };
}
