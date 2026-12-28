// The businesses that the bench of a tick runs (fleetBench.ts): what each machine is made of, and the racks of the fullest room.

import { DEEP_CHASSIS, SHORT_CHASSIS } from '../../features/board/sim';
import type { PlaceId } from './site/places';
import type { RackKind } from './site/racks';

/** The parts of a machine (`spec` or `spec@slot`), and what of the room is bought with the first one. */
export interface Rig {
  level: number;
  /** The tier of a PC's board, 0: the starter. A server has a chassis (its case tier) in its place. */
  board: number;
  chassis?: number;
  parts: readonly string[];
  room: readonly string[];
}

const STARTER: Rig = { level: 1, board: 0, parts: [], room: [] };
const MIDDLE: Rig = {
  level: 7,
  board: 2,
  parts: ['psu2', 'cpu2', 'cooler1', 'ram2', 'nvme2', 'os1', 'nic1'],
  room: ['router2', 'isp2'],
};
const top = (cpu: string): Rig => ({
  level: 14,
  board: 3,
  parts: ['psu3', cpu, 'cooler2', 'rad2', 'ram5', 'ram5', 'nvme2', 'os4', 'tpm2', 'gpu2', 'npu1', 'nic2'],
  room: ['router3', 'isp4'],
});
const TOP_THREADS = top('cpu5s');
const TOP_WIDE = top('cpu5h');

/** A server with so many processors of 8 cores and 16 threads: hot-swap parts, no cards. */
const server = (cpus: number, chassis: number = DEEP_CHASSIS): Rig => ({
  level: 14,
  board: 0,
  chassis,
  parts: [
    ...Array.from({ length: cpus }, (_, s) => [`cpus3@socket-s${s}`, `heats1@heatsink-s${s}`]).flat(),
    ...Array.from({ length: cpus }, (_, s) => [`rams1@dimm${4 * s}`, `rams1@dimm${4 * s + 1}`]).flat(),
    'psus2',
    'psus2',
    'fan80s',
    'fan80s',
    'fan80s',
    'fan80s',
    'fan80s',
    'nvme2',
    'os4',
  ],
  room: [],
});

export type Stand = readonly [kind: RackKind, place: PlaceId];

/** The racks of the fullest room. Each has a switch, so it takes 17 servers, or 4. */
const RACKS_FULL: readonly Stand[] = [
  ['full', 'a'],
  ['full', 'b'],
  ['full', 'c'],
  ['half', 'under'],
  ['half', 'd-low'],
  ['half', 'e-low'],
  ['half', 'w-low'],
];

export const ROWS: readonly { name: string; rigs: readonly Rig[]; racks?: readonly Stand[] }[] = [
  { name: 'level 1', rigs: [STARTER] },
  { name: 'level 7', rigs: [MIDDLE] },
  { name: 'level 14 cpu5s', rigs: [TOP_THREADS] },
  { name: 'level 14 cpu5h', rigs: [TOP_WIDE] },
  { name: 'two at 14', rigs: [TOP_THREADS, TOP_WIDE] },
  { name: 'two + six at 14', rigs: Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? TOP_THREADS : TOP_WIDE)) },
  { name: 'a server beside a PC', rigs: [TOP_THREADS, server(2)] },
  { name: 'two PCs + six servers', rigs: [TOP_THREADS, TOP_WIDE, ...[1, 2, 1, 2, 1, 2].map((n) => server(n))] },
  {
    name: 'the fullest room',
    rigs: [
      ...Array.from({ length: 6 }, (_, i) => (i % 2 === 0 ? TOP_THREADS : TOP_WIDE)),
      ...Array.from({ length: 3 * 17 }, (_, i) => server(1 + (i % 2))),
      ...Array.from({ length: 4 * 4 }, (_, i) => server(1 + (i % 2), SHORT_CHASSIS)),
    ],
    racks: RACKS_FULL,
  },
];
