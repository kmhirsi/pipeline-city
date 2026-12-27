// The time limit of a job, held to the engine: no honest job may come near it, on the slowest parts that can take it. OS.md "The watchdog" has the measurement of every kind of job; here are the
// kinds that came nearest to it on each PC.
import { assert, describe, expect, it } from 'vitest';
import { JobState } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';
import { jobLimit } from './jobLimit';

/** How many times the longest honest run a limit must be, at least. */
const MARGIN = 3;

interface Pc {
  name: string;
  cpu: string;
  clock: number;
  ram: string;
  cards: readonly string[];
  jobs: readonly string[];
}

const TIGHT = ['npu.perceptron:1', 'mem.chase:4', 'mem.hashtab:4', 'cli.scan:4', 'cli.matmul:4', 'cli.log:1'];
const PCS: readonly Pc[] = [
  {
    name: 'the first processor and SDRAM',
    cpu: 'cpu0',
    clock: 1.5,
    ram: 'ram0',
    cards: [],
    jobs: TIGHT,
  },
  {
    name: 'the first processor and DDR2',
    cpu: 'cpu0',
    clock: 1.5,
    ram: 'ram1',
    cards: [],
    jobs: [...TIGHT, 'npu.deep:1'],
  },
  {
    name: 'the second processor and SDRAM',
    cpu: 'cpu1',
    clock: 3,
    ram: 'ram0',
    cards: ['cooler2', 'rad1', 'psu2'],
    jobs: TIGHT,
  },
  {
    name: 'a processor that waits for its cards',
    cpu: 'cpu2',
    clock: 3,
    ram: 'ram2',
    cards: ['cooler2', 'rad1', 'psu2', 'tpm1', 'gpu1'],
    jobs: ['gpu.render:1', 'gpu.render:4', 'secure.sign:1', 'secure.vault:1'],
  },
];

/** The PC, on. */
function build(pc: Omit<Pc, 'name' | 'jobs'>): Game {
  const g = rig('nvme2', {
    cpu: pc.cpu,
    ram: pc.ram,
    keys: [],
    os: false,
    economy: { memoryFlipRate: 0 },
  });
  for (const id of [pc.ram, ...pc.cards, 'os1']) {
    const r = g.purchase(id);
    assert(r.ok && g.install(r.invId).ok, `${id} does not fit`);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  assert(g.setCpuClock(pc.clock).ok, 'the clock');
  assert(g.powerButton().ok, 'power');
  g.progress.firstKeyEjected = true; // (else the first client tells two friends)
  return g;
}

/** Plugs in a key with the job, and gives the most cycles it may run on this PC. */
function plug(g: Game, job: string): number {
  const [template = '', scale] = job.split(':');
  assert(g.enqueue({ template, scale: Number(scale) }), 'the job comes');
  const key = g.tray.waiting().at(-1);
  assert.exists(key);
  key.needs = []; // a client asks for better parts than these for some kinds: they would run all the same
  assert(g.plugKey(key.id).ok, 'plug');
  return jobLimit(key, g.board);
}

/** Runs the job in the port to its end, and gives the cycles it had the processor for. */
function cyclesOf(g: Game): number {
  const cycle = (): number => g.machine.engine?.cycle ?? 0;
  const running = (): boolean => g.kernelJobs().some((j) => j.state === JobState.Running);
  const step = (while_: () => boolean): void => {
    for (let t = 0; t < 12_000 && while_(); t++) {
      g.advanceBaseTick();
    }
  };
  step(() => !running());
  const from = cycle();
  step(running);
  const cycles = cycle() - from;
  step(() => g.pluggedKey()?.done === false);
  g.ejectKey();
  return cycles;
}

describe('the time limit of a job', { timeout: 120_000 }, () => {
  it.each(PCS)('is far above an honest run on $name', (pc) => {
    const g = build(pc);
    const runs = pc.jobs.map((job) => {
      const limit = plug(g, job);
      return limit / cyclesOf(g);
    });
    expect(Math.min(...runs)).toBeGreaterThan(MARGIN);
    expect(runs.every((r) => Number.isFinite(r))).toBe(true);
    expect({ done: g.completed, killed: g.snapshot().faults }).toStrictEqual({
      done: pc.jobs.length,
      killed: 0,
    });
  });

  it('is minutes, not hours, on a PC of the first levels', () => {
    const g = build({ cpu: 'cpu1', clock: 2, ram: 'ram1', cards: [] });
    const ticks = plug(g, 'cli.matmul:2') / (2 * 35.7);
    expect(ticks).toBeLessThan(20 * 60);
  });
});
