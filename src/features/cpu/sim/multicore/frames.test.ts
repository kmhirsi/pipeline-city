// The frames of the paged OSes (docs/OS.md "Frames"): a job's frames are a list in the frame map, its end gives back that list and nothing else, every page a job gets is clear,
// and what an address space costs a lone job.
import { afterAll, assert, describe, expect, it } from 'vitest';
import { assemble } from '../asm';
import { generate, TEMPLATES } from '@/features/jobs/sim/gen';
import { parSum } from '@/features/jobs/sim/gen/threadtest';
import {
  IRQ,
  BLOCK_BYTES,
  JOB_ROW,
  JobState,
  KERNEL_BASE,
  KSLOT,
  KSLOT_BYTES,
  ROM_DONE_VECTOR,
} from '@/core/sim/memmap';
import {
  FMAP,
  FRAME_END,
  FRAME_OWNER,
  getOsSpec,
  jobTableFor,
  FREE_BLOCK_FRAME,
  POOL3,
  RESERVED_FRAME,
  SPOOL_BLOCKS_PER_JOB,
  JT_TOP,
} from '@/features/os/sim';
import {
  FRAME_FIRST,
  FREE_FRAMES,
  JOB_BLOCKS,
  JOB_FRAMES,
  JOB_FRAMES_SMP,
  SET_OWNERS,
  TABLE_SETS,
} from '@/features/os/sim/kernel/layout';
import { ECONOMY } from '@/features/economy/sim/economy';
import { Game } from '@/worker/game/game';
import * as kit from '@/worker/game/testkit';

ECONOMY.levelGating = false;
ECONOMY.caseGating = false;

TEMPLATES['test.par2'] = parSum(2);
afterAll(() => {
  delete TEMPLATES['test.par2'];
});

const until = (g: Game, done: () => boolean, max = 20_000): void => {
  for (let t = 0; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  expect(done()).toBe(true);
};
const idle = (g: Game) => (): boolean => g.currentPhase() === 'idle-os';

/** Buys and fits `ids` in order. */
function fit(g: Game, ids: string[]): void {
  for (const id of ids) {
    const b = g.purchase(id);
    assert(b.ok, `purchase ${id}`);
    assert(g.install(b.invId).ok, `install ${id}`);
  }
}
/** Takes the RAM out. */
function pullRam(g: Game): void {
  for (const d of g.board.devices.filter((x) => x.spec.startsWith('ram'))) {
    g.uninstall(d.id);
  }
}

/** A machine with 256K of RAM on `os`, powered on and idle. */
function machine(cpu: string, os: string): Game {
  const g = new Game({
    seed: 7,
    preassembled: true,
    economy: { ...kit.econ([]), levelGating: false, caseGating: false },
  });
  g.money = 1_000_000;
  g.powerButton();
  fit(g, ['board1', 'board2', 'board3', 'psu2', cpu, 'cooler2', 'rad2']);
  pullRam(g);
  fit(g, ['ram4', 'nvme2', os]);
  g.powerButton();
  until(g, idle(g));
  return g;
}

/** The state of the job in slot `k` of the kernel's table. */
const stateOf = (g: Game, os: string, k: number): number =>
  g.machine.bus.load32(jobTableFor(getOsSpec(os)?.tier ?? 1).base + k * KSLOT_BYTES + KSLOT.STATE);

/** Puts `programs` on the queue as if they had been ingested, the first one as the oldest, from slot `first` of the job table on. */
function queueJobs(g: Game, os: string, { programs, first = 0 }: { programs: Uint32Array[]; first?: number }): void {
  const boot = g.board.devices.find((d) => d.id === g.os?.deviceId);
  assert.exists(boot);
  const disk = g.diskFor(boot);
  const spec = getOsSpec(os);
  assert.exists(spec);
  const spool = Math.ceil(spec.diskBytes / BLOCK_BYTES),
    { base } = jobTableFor(spec.tier);
  const dv = new DataView(g.machine.ram.buffer);
  for (const [n, program] of programs.entries()) {
    const k = first + n,
      lba = spool + k * SPOOL_BLOCKS_PER_JOB,
      at = base + k * KSLOT_BYTES;
    disk.poke(lba, new Uint8Array(program.buffer, program.byteOffset, program.length * 4));
    dv.setUint32(at + KSLOT.KEY, 100 + k, true);
    dv.setUint32(at + KSLOT.LEN, program.length, true);
    dv.setUint32(at + KSLOT.LBA, lba, true);
    dv.setUint32(at + KSLOT.SEQ, k + 1, true);
    dv.setUint32(at + KSLOT.STATE, JobState.Queued, true);
  }
  if (spec.tier >= 3) {
    dv.setUint32(JT_TOP, base + (first + programs.length) * KSLOT_BYTES, true);
    g.machine.raise(IRQ.USB); // the kernel sleeps until a device has something for it
  }
}
/** The idle kernel of OS 3 and 4 has cleared the blocks the jobs gave back, and made blocks again of those that became small frames. */
const isTidy = ({ machine: { bus } }: Game): boolean =>
  bus.load32(POOL3.SPLIT) === 0 && bus.load32(POOL3.AT) === 0 && bus.load32(POOL3.CLEAN) === bus.load32(POOL3.END);
/** The OS has no job, and its memory is tidy. */
const isResting = (g: Game) => (): boolean => idle(g)() && isTidy(g);
/** Runs `programs` until each has its result, the OS is idle and its memory is tidy. */
function runAll(g: Game, os: string, programs: Uint32Array[]): void {
  queueJobs(g, os, { programs });
  until(g, () => programs.every((_, k) => stateOf(g, os, k) === JobState.Result));
  until(g, idle(g));
  if (os !== 'os2') {
    until(g, () => isTidy(g));
  }
}

/** Every write the kernel makes to the frame map from now on: the entry, what it held and what it holds. */
interface MapWrite {
  frame: number;
  was: number;
  now: number;
}
function watchMap(g: Game): MapWrite[] {
  const { bus } = g.machine,
    seen: MapWrite[] = [],
    store = bus.store32.bind(bus);
  bus.store32 = (addr: number, v: number): void => {
    if (addr >= FMAP && addr < FMAP + 4 * FRAME_END) {
      seen.push({ frame: (addr - FMAP) / 4, was: bus.load32(addr), now: v >>> 0 });
    }
    store(addr, v);
  };
  return seen;
}
/** Free: alone, or in a free 16K block. */
const isFree = (w: number): boolean => w === 0 || w === FREE_BLOCK_FRAME;
/** The writes that give back a frame a job had. */
const freesOf = (writes: MapWrite[]): MapWrite[] => writes.filter((w) => isFree(w.now) && !isFree(w.was));
/** The writes that free an entry that is free already, or one of the OS's own (a free block that becomes small frames, or the other way round, is neither). */
const wrongFrees = (writes: MapWrite[]): MapWrite[] =>
  writes.filter((w) => isFree(w.now) && (w.was === w.now || w.was === RESERVED_FRAME));
const mapOf = (g: Game): number[] => Array.from({ length: FRAME_END }, (_, f) => g.machine.bus.load32(FMAP + 4 * f));
const freeIn = (map: number[]): number => map.slice(FRAME_FIRST).filter((w) => w === 0).length;
/** The kernel's own count of the free frames. */
const freeCount = (g: Game): number =>
  g.machine.bus.load32((g.machine.cores.length > 1 ? JOB_FRAMES_SMP : JOB_FRAMES) + FREE_FRAMES);
/** Whose each set of page tables is. */
const tableOwners = (g: Game): number[] =>
  Array.from({ length: TABLE_SETS }, (_, k) => g.machine.bus.load32(SET_OWNERS + 4 * k));
const kindsOf = (writes: MapWrite[]): number[] =>
  [...new Set(writes.filter((w) => !isFree(w.now)).map((w) => (w.now & FRAME_OWNER) >> 8))].toSorted((a, b) => a - b);

const job = (template: string, seed: number, scale = 1): Uint32Array =>
  generate(template, seed, { row: JOB_ROW, scale, hosted: true }).program;
/** Claims a heap page and a stack page, then writes to the OS. */
const wild = assemble(`li s1, 0x4000
  sw s1, 0(s1)
  sw s1, -4(sp)
  li s0, ${KERNEL_BASE}
  sw zero, 0(s0)`).program;
/** Two threads of one job; the second writes to the OS while the first waits for it. */
const wildThread = assemble(`addi zero, zero, 2
  sw a0, -4(sp)
  beq a0, zero, wait
  li s0, ${KERNEL_BASE}
  sw zero, 0(s0)
wait:
  j wait`).program;

/** Two threads of one job over 24 pages of the big heap: the first writes them, the second waits for the last word, checks every word, and writes to the OS when one is wrong. */
const bigShare = assemble(`addi zero, zero, 2
  li t1, 0x13000
  li t2, 0x14800
  li t3, 0x5a5a5a5a
  beq a0, zero, write
wait:
  lw t0, -4(t2)
  bne t0, t3, wait
read:
  lw t0, 0(t1)
  bne t0, t3, wrong
  addi t1, t1, 4
  bne t1, t2, read
  j done
write:
  sw t3, 0(t1)
  addi t1, t1, 4
  bne t1, t2, write
done:
  li t0, ${ROM_DONE_VECTOR}
  jalr zero, t0, 0
wrong:
  li s0, ${KERNEL_BASE}
  sw zero, 0(s0)`).program;

const MIXES = [
  { on: 'one core', os: 'os3', cpu: 'cpu2', programs: () => [job('db.index', 3), wild, job('cli.scan', 4, 3), wild] },
  { on: 'two cores', os: 'os3', cpu: 'cpu2d', programs: () => [job('db.index', 5), wild, job('db.index', 6), wild] },
  {
    on: 'two cores with threads',
    os: 'os4',
    cpu: 'cpu2d',
    programs: () => [job('test.par2', 7, 2), wildThread, job('db.index', 8), wild],
  },
];

describe("a job's frames", { timeout: 60_000 }, () => {
  it.each(MIXES)(
    'all come back once, finished or killed, on $on ($os): its image and its data, and its page tables',
    ({ os, cpu, programs }) => {
      const g = machine(cpu, os);
      const before = mapOf(g),
        writes = watchMap(g);
      runAll(g, os, programs());
      expect(g.snapshot().faults).toBe(2);
      expect(kindsOf(writes)).toStrictEqual([0, 1]);
      expect(mapOf(g)).toStrictEqual(before); // the OS's own frames are untouched and no other is taken
      expect(freeCount(g)).toBe(freeIn(before));
      const taken = writes.filter((w) => !isFree(w.now)),
        freed = freesOf(writes);
      expect(freed).toHaveLength(taken.length);
      expect(taken.filter((w) => !isFree(w.was))).toStrictEqual([]); // no frame has two owners
      expect(wrongFrees(writes)).toStrictEqual([]); // no frame is freed twice
      expect(tableOwners(g)).toStrictEqual(Array.from({ length: TABLE_SETS }, () => 0));
    },
  );

  it('come back from a job that is killed because the RAM ran out, and the next job runs', () => {
    const g = machine('cpu2', 'os3');
    const before = mapOf(g);
    runAll(g, 'os3', [job('db.index', 9, 16)]); // a 512K table
    expect(g.snapshot().faults).toBe(1);
    expect(mapOf(g)).toStrictEqual(before);
    expect(freeCount(g)).toBe(freeIn(before));
    runAll(g, 'os3', [job('db.index', 10)]);
    expect(g.snapshot().faults).toBe(1);
    expect(mapOf(g)).toStrictEqual(before);
  });
});

/** A pass over 12 pages of the heap and 70 of the big heap (more than one level 2 table), then the end of the program. */
const pass = (setup: string, each: string): string =>
  [
    setup,
    ...[
      [0x40_00, 12],
      [0x1_30_00, 70],
    ].flatMap(([from = 0, pages = 0], k) => [
      `  li t1, ${from}`,
      `  li t2, ${from + 256 * pages}`,
      `again${k}:`,
      each,
      '  addi t1, t1, 4',
      `  bne t1, t2, again${k}`,
    ]),
    `  li t0, ${ROM_DONE_VECTOR}`,
    '  jalr zero, t0, 0',
  ].join('\n');
/** Writes every word. */
const dirty = assemble(pass('  li t3, 0x5a5a5a5a', '  sw t3, 0(t1)')).program;
/** Reads every word, and writes to the OS (it is killed) when one is not zero. */
const checksClear = assemble(`${pass('', '  lw t3, 0(t1)\n  bne t3, zero, seen')}
seen:
  li s0, ${KERNEL_BASE}
  sw zero, 0(s0)`).program;

describe('the memory a job gets', { timeout: 60_000 }, () => {
  it.each([
    { os: 'os2', cpu: 'cpu2' },
    { os: 'os2', cpu: 'cpu2d' },
    { os: 'os3', cpu: 'cpu2' },
    { os: 'os3', cpu: 'cpu2d' },
    { os: 'os4', cpu: 'cpu2d' },
  ])('is clear on $os with $cpu, whatever the jobs before left in it', ({ os, cpu }) => {
    const g = machine(cpu, os);
    runAll(g, os, [dirty, dirty]);
    runAll(g, os, [checksClear, checksClear, dirty, checksClear]);
    expect(g.snapshot().faults).toBe(0);
    runAll(g, os, [assemble(`  lw t3, 0x4000(zero)\n  sw zero, ${KERNEL_BASE}(zero)`).program]); // the check itself: such a write is a fault
    expect(g.snapshot().faults).toBe(1);
  });
});

/** Runs `programs` together; the most contexts that waited for memory at once, and the most 16K entries in the tables. */
function watchMemory(g: Game, os: string, programs: Uint32Array[]): { waited: number; large: number } {
  const { bus } = g.machine;
  let waited = 0,
    large = 0;
  queueJobs(g, os, { programs });
  until(
    g,
    () => {
      waited = Math.max(waited, bus.load32(POOL3.WAITS));
      large = Math.max(large, programs.filter((_, k) => bus.load32(JOB_BLOCKS + 4 * k) !== 0).length);
      return programs.every((_, k) => stateOf(g, os, k) === JobState.Result);
    },
    60_000,
  );
  return { waited, large };
}

const PREEMPTIVE = [
  { on: 'one core', os: 'os3', cpu: 'cpu2' },
  { on: 'two cores', os: 'os3', cpu: 'cpu2d' },
  { on: 'two cores with threads', os: 'os4', cpu: 'cpu2d' },
];
describe('big jobs on the preemptive OSes', { timeout: 60_000 }, () => {
  it.each(PREEMPTIVE)(
    '$os on $on: a job that finds no free block waits for the end of another job, and none is killed',
    ({ os, cpu }) => {
      const g = machine(cpu, os);
      const before = mapOf(g);
      const { waited, large } = watchMemory(g, os, [job('db.index', 21, 4), job('db.index', 22, 4)]); // 128K tables: one fits, two do not
      expect(waited).not.toBe(0);
      expect(large).toBe(2); // each had 16K blocks
      expect(g.snapshot().faults).toBe(0);
      until(g, isResting(g));
      expect(mapOf(g)).toStrictEqual(before);
    },
  );

  it('OS 4: the threads of a job share its 16K blocks', () => {
    const g = machine('cpu2d', 'os4');
    const { large } = watchMemory(g, 'os4', [bigShare]);
    expect(large).toBe(1);
    expect(g.snapshot().faults).toBe(0);
  });
});

/** The base ticks a job takes alone on `os` (cpu2, 256K of RAM). */
function ticksOn(os: string, keys: kit.Keys): number {
  const g = kit.rig('ssd1', { cpu: 'cpu2', os: false, keys, ram: 'ram4' });
  fit(g, [os]);
  g.powerButton();
  until(g, idle(g));
  const [key] = g.trayKeyIds();
  assert.exists(key);
  assert(g.plugKey(key).ok, 'the key goes in');
  until(g, () => g.completed === 1 && g.pluggedKey() === null);
  expect(g.snapshot().faults).toBe(0);
  return g.lastCompleted?.execTicks ?? 0;
}

/** Ticks until a short job that comes in just after a long one has started has its result. */
function shortBehindLong(os: string): number {
  const g = machine('cpu2', os);
  queueJobs(g, os, { programs: [job('db.index', 1, 3)] });
  until(g, () => stateOf(g, os, 0) === JobState.Running);
  const start = g.baseTick;
  queueJobs(g, os, { programs: [job('cli.log', 2)], first: 1 });
  until(g, () => stateOf(g, os, 1) === JobState.Result);
  return g.baseTick - start;
}

/** Ticks for one scan with OS 3 to itself. */
function loneScan(cpu: string): number {
  const g = machine(cpu, 'os3');
  const start = g.baseTick;
  runAll(g, 'os3', [job('cli.scan', 1, 16)]);
  return g.baseTick - start;
}

describe('a short job behind long ones', { timeout: 60_000 }, () => {
  it('has its result on OS 3 in less than half the time of OS 2: the timer slice is shorter than most jobs', () => {
    expect(shortBehindLong('os3') / shortBehindLong('os2')).toBeLessThan(0.45);
  });

  it('on four logical cores the slice leaves the big lock time to be free: a lone job is at most three times slower than on one core', () => {
    expect(loneScan('cpu3t') / loneScan('cpu2')).toBeLessThan(3);
  });
});

describe('what the address space of a lone job costs', { timeout: 60_000 }, () => {
  it.each([
    { template: 'cli.calc', paged: 1.15, preemptive: 1.7 },
    { template: 'cli.log', paged: 1.15, preemptive: 1.7 },
    // (22, 66 and 76 ticks. OS 1 lost a tick when its USB waits got shorter: the ratio rose, OS 2 is not slower)
    { template: 'db.index', paged: 3, preemptive: 4.9 },
  ])(
    '$template: at most $paged times OS 1 on OS 2, and $preemptive times on OS 3',
    ({ template, paged, preemptive }) => {
      const keys = [{ template, scale: 1 }];
      const flat = ticksOn('os1', keys);
      expect(ticksOn('os2', keys) / flat).toBeLessThanOrEqual(paged);
      expect(ticksOn('os3', keys) / flat).toBeLessThanOrEqual(preemptive);
    },
  );
});
