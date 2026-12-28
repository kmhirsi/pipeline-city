// The time table a job is paid by (`JOB_TICKS`), held to the engine: each kind runs on the PC its level expects and must take about the time the table says.
import { describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';
import { dexEntry } from '../../jobs/sim/jobdex';
import { JOB_TICKS } from './jobTicks';
import { jobClass } from './levels';

/** A processor and memory of the level a kind arrives at, and the cards it asks for. */
type Pc = Parameters<typeof rig>[1] & { cards?: string[] };
const EARLY: { pc: Pc; kinds: string[] } = {
  pc: { cpu: 'cpu1', ram: 'ram2' },
  kinds: ['sort', 'scan', 'chase', 'stream', 'db', 'loan', 'orbit'],
};
const LATE: { pc: Pc; kinds: string[] } = {
  pc: { cpu: 'cpu3', ram: 'ram3', cards: ['cooler2', 'rad1', 'psu2', 'tpm1', 'gpu1'] },
  kinds: ['hashtab', 'secure', 'encrypt', 'vadd', 'blur3', 'mandel'],
};
const CASES = [EARLY, LATE].flatMap(({ pc, kinds }) => kinds.map((kind) => ({ kind, pc })));

/** The time the table gives a kind. */
const tableTicks = (kind: string): number => JOB_TICKS[kind] ?? 0;

/** Buys and fits the cards, plugs the cables and presses the power button. A refusal is an error. */
function build(g: Game, cards: readonly string[]): void {
  for (const id of cards) {
    const r = g.purchase(id);
    if (!r.ok || !g.install(r.invId).ok) {
      throw new Error(`${id} does not fit`);
    }
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  if (!g.powerButton().ok) {
    throw new Error('the PC does not start');
  }
}

/** Serves the waiting keys one after another, and returns the time each held the PC. */
function serve(g: Game, jobs: number): number[] {
  const taken: number[] = [];
  for (let t = 0; t < 1500 && taken.length < jobs; t++) {
    const before = g.completed;
    g.advanceBaseTick();
    const next = g.trayKeyIds().at(0);
    if (g.pluggedKey() === null && next !== undefined) {
      g.plugKey(next);
    } else if (g.pluggedKey()?.done === true) {
      g.ejectKey();
    }
    if (g.completed > before) {
      taken.push(g.lastCompleted?.execTicks ?? 0);
    }
  }
  return taken;
}

/** The mean time `kind` holds the PC, over a few seeds. */
function measure(kind: string, { cards = [], ...pc }: Pc): number {
  const entry = dexEntry(kind);
  const scale = entry?.scale ?? jobClass(entry?.cls ?? '')?.scale ?? 1;
  const taken = [1, 2].flatMap((seed) => {
    const keys = [0, 1].map(() => ({ template: entry?.template ?? '', scale }));
    // The job of a client: the kernel reads it at the pace of the drive.
    const g = rig('ssd1', { ...pc, seed, keys, economy: { memoryFlipRate: 0, keyLoadBoosted: false } });
    build(g, cards);
    return serve(g, keys.length);
  });
  if (taken.length !== 4) {
    throw new Error(`${kind}: ${taken.length} of 4 jobs ran`);
  }
  return taken.reduce((a, b) => a + b, 0) / taken.length;
}

describe('the time a job is paid for', () => {
  it.each(CASES)('$kind takes about that long on a $pc.cpu machine', { timeout: 60_000 }, ({ kind, pc }) => {
    const ratio = measure(kind, pc) / tableTicks(kind);
    expect(ratio).toBeGreaterThan(0.6);
    expect(ratio).toBeLessThan(1.5);
  });

  it('a picture holds the PC with the first card for less than a minute, not a quarter of an hour', () => {
    expect(measure('mandel', LATE.pc)).toBeLessThan(240);
  }, 60_000);
});
