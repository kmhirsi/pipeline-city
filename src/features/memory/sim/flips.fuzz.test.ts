import { describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';

/** Jobs that stream, sort, walk tables and multiply: flips reach code, data and pointers of many shapes. */
const KEYS = ['cli.scan', 'mem.transpose', 'cli.calc', 'db.index', 'cli.log', 'web.page'].map((template) => ({
  template,
}));
/** Jobs that send the maths chip its numbers and commands. */
const MATHS = ['cli.loan', 'cli.wave', 'cli.orbit', 'cli.loan'].map((template) => ({ template }));

interface Build {
  name: string;
  cpu: string;
  ram: string;
  os: 'os1' | 'os2' | 'os3' | null;
  /** A module in the helper slot. */
  helper?: 'cache1' | 'fpu1';
  /** Runs of the build, each `TICKS` long. */
  seeds: number;
}
const TICKS = 500;
const BUILDS: Build[] = [
  { name: 'no OS, unpipelined', cpu: 'cpu0', ram: 'ram1', os: null, seeds: 5 },
  { name: 'no OS, in-order', cpu: 'cpu2', ram: 'ram1', os: null, seeds: 5 },
  { name: 'no OS, out-of-order', cpu: 'cpu4', ram: 'ram1', os: null, seeds: 3 },
  { name: 'OS 1, in-order', cpu: 'cpu1', ram: 'ram1', os: 'os1', seeds: 5 },
  { name: 'OS 1, out-of-order', cpu: 'cpu4', ram: 'ram1', os: 'os1', seeds: 3 },
  { name: 'OS 2, in-order', cpu: 'cpu2', ram: 'ram2', os: 'os2', seeds: 5 },
  { name: 'OS 2, out-of-order', cpu: 'cpu4', ram: 'ram2', os: 'os2', seeds: 3 },
  { name: 'OS 3, out-of-order', cpu: 'cpu4', ram: 'ram4', os: 'os3', seeds: 1 },
  { name: 'no OS, in-order, maths chip', cpu: 'cpu2', ram: 'ram1', os: null, helper: 'fpu1', seeds: 3 },
  { name: 'OS 1, in-order, maths chip', cpu: 'cpu1', ram: 'ram1', os: 'os1', helper: 'fpu1', seeds: 3 },
  { name: 'OS 2, in-order, cache module', cpu: 'cpu2', ram: 'ram2', os: 'os2', helper: 'cache1', seeds: 2 },
];

const machineOf = (b: Build, seed: number): Game => {
  const g = rig('ssd1', {
    cpu: b.cpu,
    ram: b.ram,
    os: false,
    seed,
    keys: b.helper === 'fpu1' ? MATHS : KEYS,
    economy: { memoryFlipRate: 0.2 },
  });
  for (const id of [b.os, b.helper ?? null].filter((x) => x !== null)) {
    const bought = g.purchase(id);
    const r = bought.ok ? g.install(bought.invId) : bought;
    if (!r.ok) {
      throw new Error(`${id}: ${r.reason}`);
    }
  }
  return g;
};

/** What a player does between ticks: feed the port, take the key out, and switch a stopped machine off and on. */
function attend(g: Game): void {
  if (g.currentPhase() === 'error' || g.pluggedKey()?.done === true) {
    g.powerButton();
    g.ejectKey();
  }
  if (g.pluggedKey() === null) {
    const [next] = g.trayKeyIds();
    if (next === undefined) {
      g.enqueue({ template: 'cli.scan', scale: 1, cls: 'cli' });
    } else {
      g.plugKey(next);
    }
  }
  if (!g.powered) {
    g.powerButton();
  }
}

/** Plays build `b` for each seed; the first throw of each run, and the bits flipped. */
function play(b: Build): { thrown: string[]; flips: number } {
  const thrown: string[] = [];
  let flips = 0;
  for (let seed = 1; seed <= b.seeds; seed++) {
    const g = machineOf(b, seed);
    try {
      for (let t = 0; t < TICKS; t++) {
        attend(g);
        g.advanceBaseTick();
      }
      g.snapshot();
    } catch (error) {
      thrown.push(`seed ${seed}, tick ${g.baseTick}: ${String(error)}`);
    }
    flips += g.bitFlips;
  }
  return { thrown, flips };
}

describe('a flipped bit in a job never throws out of the sim', () => {
  it.each(BUILDS)('$name', (b) => {
    const { thrown, flips } = play(b);
    expect(thrown).toStrictEqual([]);
    expect(flips).toBeGreaterThan(10);
  });
});
