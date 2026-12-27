// Words for the modules of the helper slot (HELPER.md) and for the parts of them the board draws: an id is the slot and the part, `helper0.tags`. Pure. It
// imports nothing from logic.ts (logic.ts imports this).

import type * as specs from '../../board/sim/specs';
import type { Snapshot } from '@/worker/game/game';
import type { Description } from '@/core/ui/regions';
import type { CacheView } from '../sim/view';
import type { FpuView } from '../sim/fputypes';

export const HELPER_PLAIN =
  'A module for the helper slot beside the processor. There is one slot: take a cache module for jobs that read a lot of memory, or a maths coprocessor for jobs that calculate.';

const CACHE_PLAIN =
  'Fast memory chips between the processor and the memory sticks. They keep what was read last, so the processor waits less. For memory jobs: scans, look-ups, databases. The slower your memory, the more it helps. It does almost nothing for calculation jobs.';
const FPU_PLAIN =
  'A second chip that only does sums with fractions: add, subtract, multiply, divide. The processor hands it the numbers and takes the answer back. For calculation jobs: loan plans, curves, orbits. It does nothing for other jobs.';

/** What a module is and who it is for. */
export const helperPlain = (spec: specs.HelperSpec): string => (spec.cache ? CACHE_PLAIN : FPU_PLAIN);

/** The module's numbers, one by one. */
export function helperBits(spec: specs.HelperSpec): string[] {
  if (spec.cache) {
    const { lines, ways } = spec.cache;
    return [
      `${(lines * 16) / 1024}K static RAM`,
      `${lines} lines of 16 bytes, ${ways}-way`,
      'writes go through to RAM',
    ];
  }
  if (spec.fpu) {
    const { add, mul, div } = spec.fpu;
    return ['32-bit numbers, a stack of 8', `add ${add}, multiply ${mul}, divide ${div} cycles`];
  }
  return [];
}

/** One line for the shop's tooltip. */
export const helperBrief = (spec: specs.HelperSpec): string =>
  spec.cache
    ? `${(spec.cache.lines * 16) / 1024}K cache between CPU and memory, ${spec.loadW} W`
    : `adds, multiplies and divides fractions, ${spec.loadW} W`;

const percent = (part: number, all: number): string => (all === 0 ? '0%' : `${Math.round((100 * part) / all)}%`);
const num = (x: number): string => (Number.isInteger(x) ? String(x) : x.toPrecision(5));

interface CacheState {
  v: CacheView | null;
}
interface FpuState {
  v: FpuView | null;
}

const SIGN = { add: '+', sub: '-', mul: 'x', div: '/' } as const;

const CACHE_PARTS: Readonly<Record<string, (p: CacheState) => Description>> = {
  tags: ({ v }) => ({
    title: 'Tag chip',
    plain:
      'The list of what is where. For each read it takes two entries at once and compares both with the address. A match is a hit: the data chips answer and the memory sticks stay out of it.',
    nerd: v
      ? `${v.sets} sets x ${v.ways} ways | ${v.stats.hits} hits, ${v.stats.misses} misses (${percent(v.stats.hits, v.stats.hits + v.stats.misses)} hits)`
      : 'two comparators, one per way',
  }),
  cmp: ({ v }) => ({
    title: 'Comparators',
    plain:
      'One for each way. Each holds the tag it has read against the tag of the address, bit by bit, and says at once if they are the same.',
    nerd: v ? `${v.stats.hits} matches, ${v.stats.misses} times neither way matched` : '18 bits wide, one per way',
  }),
  data: ({ v }) => ({
    title: 'Data chips',
    plain:
      'Static RAM: each bit is a small loop of transistors that holds by itself, so it needs no refresh and answers at once. A line of 16 bytes fills from the memory sticks after a miss.',
    nerd: v
      ? `${v.filled} of ${v.lines} lines in use (${percent(v.filled, v.lines)}) | ${v.stats.writes} words written`
      : 'lines of 16 bytes',
  }),
  ctl: ({ v }) => ({
    title: 'Cache controller',
    plain:
      'Watches the memory bus. It starts the look-up, picks the line to throw out when a set is full (the one used longest ago), and copies the words the processor writes.',
    nerd: v ? `${v.stats.hits + v.stats.misses + v.stats.writes} accesses since power-on` : 'write-through',
  }),
};

const FPU_PARTS: Readonly<Record<string, (p: FpuState) => Description>> = {
  stack: ({ v }) => ({
    title: 'Register stack',
    plain:
      'Eight places for numbers, used like a pile of plates. The processor puts numbers on top; an operation takes the top two and leaves the answer.',
    nerd: v
      ? `${v.stack.length} of 8 in use${v.stack.length > 0 ? ` | top ${num(v.stack.at(-1) ?? 0)}` : ''}`
      : '8 x 32 bits',
  }),
  unit: ({ v }) => ({
    title: 'Arithmetic unit',
    plain:
      'Does the sum in steps: line up the two numbers, work on their digits, shift the answer back into shape, round it. A division goes round the digit step many times.',
    nerd: v
      ? `${v.op === null ? 'idle' : `${num(v.a)} ${SIGN[v.op]} ${num(v.b)}, ${v.left} cycles left`} | ${v.ops.add + v.ops.sub} adds, ${v.ops.mul} multiplies, ${v.ops.div} divides`
      : 'add, subtract, multiply, divide',
  }),
  bus: ({ v }) => ({
    title: 'Bus interface',
    plain:
      'Takes numbers and commands from the processor. If the unit is still working when the processor wants the answer, it makes the processor wait.',
    nerd: v ? `the CPU waited ${v.waits} cycles since power-on` : 'status, push, command, pop',
  }),
};

const ID = /^(?<slot>helper\d+)\.(?<part>[a-z]+)$/u;

/** Is this the id of a part of the helper module? */
export function isHelperId(id: string): boolean {
  const part = ID.exec(id)?.groups?.['part'];
  return part !== undefined && (Object.hasOwn(CACHE_PARTS, part) || Object.hasOwn(FPU_PARTS, part));
}

/** Describe a part of the module by its id; null when the id is not one. `s` adds what it is doing now. */
export function describeHelperId(id: string, s?: Snapshot | null): Description | null {
  const part = ID.exec(id)?.groups?.['part'];
  if (part === undefined) {
    return null;
  }
  const live = s?.helper;
  const cache = Object.hasOwn(CACHE_PARTS, part) ? CACHE_PARTS[part] : undefined;
  if (cache) {
    return cache({ v: live?.kind === 'cache' ? live : null });
  }
  const fpu = Object.hasOwn(FPU_PARTS, part) ? FPU_PARTS[part] : undefined;
  return fpu ? fpu({ v: live?.kind === 'fpu' ? live : null }) : null;
}
